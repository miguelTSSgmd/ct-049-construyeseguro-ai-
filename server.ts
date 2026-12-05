import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '2mb' }));

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

interface AnalyzePlanBody {
  country?: 'PE' | 'CO';
  buildingContext?: {
    floors?: number;
    structuralSystem?: string;
    seismicZone?: string;
    soilType?: string;
  };
  floorplan?: Record<string, unknown>;
}

app.post('/api/analyze-plan', async (req: Request, res: Response) => {
  try {
    const body = req.body as AnalyzePlanBody;
    if (!body || !body.floorplan || typeof body.floorplan !== 'object') {
      res.status(400).json({ error: 'Se requiere la estructura del plano en JSON para el análisis.' });
      return;
    }

    const country = body.country === 'CO' ? 'CO' : 'PE';
    const floors = Math.max(1, Math.min(5, Number(body.buildingContext?.floors) || 2));
    const structuralSystem = String(body.buildingContext?.structuralSystem || 'Albañilería confinada');
    const seismicZone = String(
      body.buildingContext?.seismicZone || (country === 'PE' ? 'Zona 4 (Costa / Lima)' : 'Amenaza Sísmica Alta')
    );
    const soilType = String(body.buildingContext?.soilType || 'Suelo intermedio (S2 / Perfil C-D)');

    const normContext =
      country === 'PE'
        ? 'Reglamento Nacional de Edificaciones del Perú (RNE): Norma A.020 (Vivienda: áreas y dimensiones mínimas, iluminación, ventilación, área libre), Norma E.030 (Diseño Sismorresistente), Norma E.060 (Concreto Armado) y Norma E.070 (Albañilería: espesores mínimos de muros portantes, confinamiento con columnas y vigas, densidad de muros).'
        : 'Reglamento Colombiano de Construcción Sismo Resistente (NSR-10): Título A (Requisitos generales de diseño sismo resistente), Título C (Concreto estructural), Título D (Mampostería estructural), Título E (Casas de uno y dos pisos: muros confinados, longitudes máximas sin apoyo, aberturas) y normativa urbanística residencial aplicable.';

    const systemInstruction = `Eres un ingeniero civil y arquitecto especialista en normativa residencial de ${
      country === 'PE' ? 'Perú' : 'Colombia'
    }.
Analiza el plano arquitectónico y estructural entregado en JSON y evalúalo estrictamente bajo: ${normContext}
Sé técnico, preciso, práctico y directo en español. Basa todas tus observaciones exclusivamente en las medidas, espesores, luces, secciones, áreas y columnas presentes en el JSON del plano y el contexto constructivo.`;

    const prompt = `Analiza el siguiente proyecto de vivienda en ${country === 'PE' ? 'Perú' : 'Colombia'}:
Contexto constructivo:
- Pisos proyectados: ${floors}
- Sistema estructural: ${structuralSystem}
- Zona sísmica: ${seismicZone}
- Tipo de suelo estimado: ${soilType}

Datos del plano (unidades en metros y m²):
${JSON.stringify(body.floorplan, null, 2)}

Devuelve el análisis técnico estructurado indicando cumplimiento normativo específico, observaciones sobre muros, columnas, luces estructurales, distribución de ambientes y recomendaciones accionables.`;

    const schema = {
      type: Type.OBJECT,
      properties: {
        resumenEjecutivo: {
          type: Type.STRING,
          description: 'Resumen técnico claro de 2 a 4 oraciones sobre el estado general del diseño.',
        },
        normaPrincipal: {
          type: Type.STRING,
          description: 'Nombre oficial de la normativa aplicada (RNE o NSR-10).',
        },
        evaluacionNormativa: {
          type: Type.ARRAY,
          description: 'Lista de verificaciones normativas clave basadas en las medidas del plano.',
          items: {
            type: Type.OBJECT,
            properties: {
              codigoNorma: {
                type: Type.STRING,
                description: 'Código o artículo referencial (ej. RNE E.070 Art. 19, NSR-10 E.3.5).',
              },
              criterio: {
                type: Type.STRING,
                description: 'Aspecto evaluado (ej. Espesor de muros portantes, Luz máxima entre columnas).',
              },
              estado: {
                type: Type.STRING,
                description: 'Debe ser exactamente: cumple, observacion, o no_cumple.',
              },
              detalle: {
                type: Type.STRING,
                description: 'Explicación técnica basada en los datos reales del plano.',
              },
            },
            required: ['codigoNorma', 'criterio', 'estado', 'detalle'],
          },
        },
        recomendacionesEstructurales: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Recomendaciones concretas sobre columnas, muros portantes, cimentación o luces.',
        },
        recomendacionesArquitectonicas: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Recomendaciones concretas sobre ventilación, iluminación, circulación y zonificación.',
        },
      },
      required: [
        'resumenEjecutivo',
        'normaPrincipal',
        'evaluacionNormativa',
        'recomendacionesEstructurales',
        'recomendacionesArquitectonicas',
      ],
    };

    const ai = getGeminiClient();
    const modelsToTry: Array<{ model: string; useLowThinking: boolean }> = [
      { model: 'gemini-4-hydrogen', useLowThinking: true },
      { model: 'gemini-3.1-flash-lite', useLowThinking: false },
    ];

    const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

    const extractErrorInfo = (err: unknown): { code: number; statusText: string; rawMsg: string } => {
      const anyErr = err as { status?: number; message?: string } | null;
      const rawMsg = anyErr?.message || 'Error inesperado';
      let code = typeof anyErr?.status === 'number' ? anyErr.status : 500;
      let statusText = '';

      try {
        const parsedErr = JSON.parse(rawMsg);
        if (parsedErr?.error) {
          if (typeof parsedErr.error.code === 'number') code = parsedErr.error.code;
          if (typeof parsedErr.error.status === 'string') statusText = parsedErr.error.status;
        }
      } catch {
        if (rawMsg.includes('503') || rawMsg.includes('UNAVAILABLE')) code = 503;
        else if (rawMsg.includes('429') || rawMsg.includes('RESOURCE_EXHAUSTED')) code = 429;
        else if (rawMsg.includes('403') || rawMsg.includes('PERMISSION_DENIED')) code = 403;
        else if (rawMsg.includes('400') || rawMsg.includes('API_KEY_INVALID')) code = 400;
      }
      return { code, statusText, rawMsg };
    };

    let responseText = '';
    let lastErr: unknown = null;

    for (const candidate of modelsToTry) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const response = await ai.models.generateContent({
            model: candidate.model,
            contents: prompt,
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              responseSchema: schema,
              ...(candidate.useLowThinking
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
            },
          });
          responseText = (response.text ?? '').trim();
          if (responseText) break;
        } catch (err: unknown) {
          lastErr = err;
          const info = extractErrorInfo(err);
          const isTransient =
            info.code === 503 ||
            info.code === 502 ||
            info.code === 504 ||
            info.code === 429 ||
            info.statusText === 'UNAVAILABLE';
          if (!isTransient) {
            throw err;
          }
          // Backoff exponencial antes de reintentar o pasar al siguiente modelo
          await sleep(700 * Math.pow(2, attempt));
        }
      }
      if (responseText) break;
    }

    if (!responseText) {
      if (lastErr) throw lastErr;
      res.status(502).json({ error: 'El servicio de IA devolvió una respuesta vacía.' });
      return;
    }

    const parsed = JSON.parse(responseText);
    res.json({ ok: true, analysis: parsed });
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : 'Error inesperado al analizar el plano.';
    if (rawMsg === 'GEMINI_API_KEY_MISSING') {
      res.status(500).json({
        error: 'No se encontró GEMINI_API_KEY configurada en Settings > Secrets.',
      });
      return;
    }

    let statusCode = 500;
    let friendlyMsg = rawMsg;

    if (rawMsg.includes('503') || rawMsg.includes('UNAVAILABLE')) {
      statusCode = 503;
      friendlyMsg =
        'El servicio de IA está experimentando un pico temporal de demanda (503). Se reintentó automáticamente sin éxito; por favor vuelve a intentarlo en unos segundos.';
    } else if (rawMsg.includes('429') || rawMsg.includes('RESOURCE_EXHAUSTED')) {
      statusCode = 429;
      friendlyMsg =
        'Se alcanzó el límite temporal de solicitudes de la API de Gemini (429). Espera un momento o verifica tu cuota en Settings > Secrets.';
    } else if (rawMsg.includes('403') || rawMsg.includes('API_KEY_INVALID') || rawMsg.includes('400')) {
      statusCode = 403;
      friendlyMsg =
        'La clave de API de Gemini no es válida o no tiene permisos suficientes. Verifícala en Settings > Secrets.';
    }

    console.error('Error en /api/analyze-plan:', err);
    res.status(statusCode).json({ error: friendlyMsg });
  }
});

async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`ConstruyeSeguro AI server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
