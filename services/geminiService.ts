
import { GoogleGenAI, Type } from "@google/genai";
import { SYSTEM_INSTRUCTION } from "../constants";
import { UserProfile, WeeklyPlan, CoachTip } from "../types";

const getAI = () => new GoogleGenAI({ apiKey: process.env.API_KEY || "" });

/**
 * Utility to retry API calls with exponential backoff.
 * Especially useful for "Quota exceeded" (429) errors.
 */
async function withRetry<T>(fn: () => Promise<T>, maxRetries = 3, initialDelay = 1000): Promise<T> {
  let lastError: any;
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fn();
    } catch (err: any) {
      lastError = err;
      const isQuotaError = err?.message?.includes('429') || err?.message?.toLowerCase().includes('quota');
      const isServiceError = err?.message?.includes('500') || err?.message?.includes('503');
      
      if (isQuotaError || isServiceError) {
        const delay = initialDelay * Math.pow(2, i);
        console.warn(`Gemini API: Error detectado (${err.message}). Reintentando en ${delay}ms... (Intento ${i + 1}/${maxRetries})`);
        await new Promise(resolve => setTimeout(resolve, delay));
        continue;
      }
      throw err; // If it's another type of error, throw immediately
    }
  }
  throw lastError;
}

export const generateTTS = async (text: string): Promise<string> => {
  return withRetry(async () => {
    const ai = getAI();
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-preview-tts",
      contents: [{ parts: [{ text: `Lee con voz clara y pausada: ${text}` }] }],
      config: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: 'Kore' },
          },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) throw new Error("No se pudo generar el audio.");
    return base64Audio;
  });
};

export const generateActivityIllustration = async (title: string, description: string): Promise<string> => {
  return withRetry(async () => {
    const ai = getAI();
    const prompt = `Una ilustración artística estilo acuarela (watercolor), tierna y profesional, con una paleta de colores suaves (pasteles cálidos). La imagen debe representar de forma clara, segura y respetuosa la siguiente actividad terapéutica para niños: "${title}. ${description}". El enfoque debe estar en la interacción afectiva o el desarrollo del niño. Minimalista, sin texto en absoluto, sin bordes negros fuertes, transmitiendo paz, conexión emocional y enfoque educativo.`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: {
        parts: [{ text: prompt }]
      },
      config: {
        imageConfig: {
          aspectRatio: "1:1"
        }
      }
    });

    const part = response.candidates?.[0]?.content?.parts?.find(p => p.inlineData);
    if (part?.inlineData) {
      return `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
    }
    
    throw new Error("No se pudo generar la ilustración");
  }, 2, 2000); // Fewer retries for images as they are more "expensive" in quota
};

export const analyzeAndGeneratePlan = async (profile: UserProfile): Promise<WeeklyPlan> => {
  return withRetry(async () => {
    const ai = getAI();
    
    let durationInstruction = "30-45 minutos";
    if (profile.adultAvailability === 'low') {
      durationInstruction = "micro-actividades breves de 10-15 minutos que se puedan integrar en rutinas (baño, comida, traslados)";
    } else if (profile.adultAvailability === 'medium') {
      durationInstruction = "20-30 minutos enfocados";
    }

    const prompt = `Analiza estos datos de entrevista para ${profile.childName} (${profile.age}):
    - Motricidad: Gateó ${profile.motorMilestones.crawledAt}, Caminó ${profile.motorMilestones.walkedAt}, Puntas: ${profile.motorMilestones.toesWalking}, Salta: ${profile.motorMilestones.runsAndJumps}.
    - Lenguaje: Palabras ${profile.language.wordCount}, Frases: ${profile.language.sentenceFormation}, Dificultades: ${profile.language.phoneticDifficulties.join(', ')}, Inteligibilidad: ${profile.language.intelligibility}.
    - Conducta: Berrinches ${profile.behavior.tantrums}, Regresiones: ${profile.behavior.regressions}, Tolerancia: ${profile.behavior.frustrationTolerance}.
    - Hábitos: Azúcar ${profile.habits.sugarConsumption}, Pantallas ${profile.habits.screenTimeHours}h, Noche: ${profile.habits.nightScreens}.
    - Adulto: Disponibilidad de tiempo: ${profile.adultAvailability}, Estado emocional: ${profile.adultEmotionalState}.

    TAREAS:
    1. Clasifica 3 áreas prioritarias de desarrollo (usando los estados: 'fortalecer', 'estimular' o 'acompañar').
    2. Genera un plan de actividades semanal (lunes a domingo). 
    3. IMPORTANTE: Dado que la disponibilidad del adulto es ${profile.adultAvailability}, las actividades deben durar aproximadamente ${durationInstruction}. Deben ser efectivas pero realistas.
    4. Da un consejo motivador corto y empático para el adulto.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            prioritizedAreas: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  area: { type: Type.STRING },
                  status: { type: Type.STRING },
                  description: { type: Type.STRING }
                },
                required: ["area", "status", "description"]
              }
            },
            schedule: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  day: { type: Type.STRING },
                  activities: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING },
                        description: { type: Type.STRING },
                        duration: { type: Type.STRING },
                        type: { type: Type.STRING }
                      },
                      required: ["title", "description", "duration", "type"]
                    }
                  }
                },
                required: ["day", "activities"]
              }
            },
            advice: { type: Type.STRING }
          },
          required: ["prioritizedAreas", "schedule", "advice"]
        }
      }
    });

    return JSON.parse(response.text || "{}");
  });
};

export const getCoachingTips = async (profile: UserProfile): Promise<CoachTip[]> => {
  return withRetry(async () => {
    const ai = getAI();
    const prompt = `Genera 3 escenarios comunes basados en el comportamiento de ${profile.childName}: ${profile.behavior.tantrums} berrinches, ${profile.behavior.regressions ? 'regresiones presentes' : 'sin regresiones'}.
    Incluye qué decir exactamente para corregir sin castigar y fomentar el vínculo, considerando que el adulto se siente ${profile.adultEmotionalState}.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              scenario: { type: Type.STRING },
              whatToSay: { type: Type.STRING },
              whatToAvoid: { type: Type.STRING },
              reasoning: { type: Type.STRING }
            },
            required: ["scenario", "whatToSay", "whatToAvoid", "reasoning"]
          }
        }
      }
    });

    return JSON.parse(response.text || "[]");
  });
};

export const getEduContent = async (topic: string): Promise<string> => {
  return withRetry(async () => {
    const ai = getAI();
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Explica "${topic}" de forma psicoeducativa para un padre/madre. Enfócate en hitos del desarrollo, impacto de azúcar/pantallas o validación emocional. Usa un lenguaje sencillo y libre de tecnicismos.`,
      config: { systemInstruction: SYSTEM_INSTRUCTION }
    });
    return response.text || "No se pudo generar el contenido.";
  });
};

export const getSupportResponse = async (message: string, profile: UserProfile): Promise<string> => {
  return withRetry(async () => {
    const ai = getAI();
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `El adulto dice: "${message}". Se siente ${profile.adultEmotionalState}. Valida sus emociones y apoya su labor de cuidado sin juzgar.`,
      config: { systemInstruction: SYSTEM_INSTRUCTION }
    });
    return response.text || "Estoy aquí para apoyarte.";
  });
};
