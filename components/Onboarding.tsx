
import React, { useState } from 'react';
import { UserProfile } from '../types';

interface OnboardingProps {
  onComplete: (profile: UserProfile) => void;
}

const Onboarding: React.FC<OnboardingProps> = ({ onComplete }) => {
  const [step, setStep] = useState(0); // Step 0 is Disclaimer
  const [profile, setProfile] = useState<UserProfile>({
    childName: '',
    age: '',
    sex: '',
    attendsSchool: false,
    hasYoungerSiblings: false,
    previousTherapies: [],
    motorMilestones: { toesWalking: false, runsAndJumps: true },
    language: { wordCount: '', sentenceFormation: false, phoneticDifficulties: [], intelligibility: 'clear' },
    behavior: { tantrums: 'rare', regressions: false, frustrationTolerance: 'medium', socialPreference: 'shared' },
    habits: { sugarConsumption: 'none', screenTimeHours: '0', nightScreens: false },
    adultAvailability: 'medium',
    adultExperience: 'beginner',
    adultEmotionalState: 'Cansancio',
    onboarded: false,
  });

  const handleNext = () => setStep(step + 1);
  const handleBack = () => setStep(step - 1);

  const togglePhonetic = (p: string) => {
    setProfile(prev => ({
      ...prev,
      language: {
        ...prev.language,
        phoneticDifficulties: prev.language.phoneticDifficulties.includes(p)
          ? prev.language.phoneticDifficulties.filter(item => item !== p)
          : [...prev.language.phoneticDifficulties, p]
      }
    }));
  };

  const finish = () => {
    onComplete({ ...profile, onboarded: true });
  };

  const inputClass = "w-full p-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-teal-500 outline-none transition-all text-sm";
  const btnPrimary = "flex-1 bg-teal-600 hover:bg-teal-700 text-white font-semibold py-3 px-6 rounded-xl transition-all shadow-md active:scale-95 disabled:opacity-50";
  const btnSecondary = "px-6 py-3 font-medium text-slate-500 hover:text-slate-700 transition-all";

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50">
      <div className="bg-white rounded-3xl shadow-xl p-8 max-w-lg w-full border border-slate-100">
        
        {step === 0 && (
          <div className="text-center space-y-6">
            <div className="w-20 h-20 bg-teal-100 rounded-full flex items-center justify-center text-teal-600 mx-auto mb-4">
              <i className="fa-solid fa-hands-holding-child text-3xl"></i>
            </div>
            <h2 className="text-2xl font-bold text-slate-800">Bienvenido a Vínculo Fuerte</h2>
            <div className="bg-amber-50 border border-amber-100 p-4 rounded-2xl text-left">
              <h3 className="text-amber-800 font-bold text-sm mb-2 flex items-center gap-2">
                <i className="fa-solid fa-triangle-exclamation"></i>
                Aviso Importante
              </h3>
              <p className="text-amber-700 text-xs leading-relaxed">
                Esta evaluación es orientativa y educativa. No sustituye un diagnóstico médico. 
                Si detectas señales de alerta graves, acude a un especialista. No usamos etiquetas diagnósticas, 
                nos enfocamos en estimular el desarrollo de tu hijo/a de forma positiva.
              </p>
            </div>
            <button onClick={handleNext} className="w-full bg-teal-600 text-white font-bold py-4 rounded-2xl shadow-lg">Entiendo y quiero empezar</button>
          </div>
        )}

        {step > 0 && (
          <>
            <div className="mb-6">
              <div className="flex justify-between items-center mb-2">
                <span className="text-[10px] font-bold text-teal-600 uppercase tracking-widest">Paso {step} de 7</span>
                <div className="h-1.5 w-32 bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full bg-teal-500 transition-all duration-300" style={{ width: `${(step / 7) * 100}%` }}></div>
                </div>
              </div>
              <h2 className="text-xl font-bold text-slate-800">
                {step === 1 && "Datos Generales"}
                {step === 2 && "Hitos del Desarrollo"}
                {step === 3 && "Lenguaje y Habla"}
                {step === 4 && "Conducta y Emoción"}
                {step === 5 && "Juego y Socialización"}
                {step === 6 && "Hábitos Diarios"}
                {step === 7 && "Tu Bienestar"}
              </h2>
            </div>

            <div className="space-y-4 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
              {step === 1 && (
                <>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase">Nombre del niño/a</label>
                    <input type="text" className={inputClass} placeholder="Ej: Mateo" value={profile.childName} onChange={e => setProfile({...profile, childName: e.target.value})} />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase">Edad exacta</label>
                    <input type="text" className={inputClass} placeholder="Ej: 3 años y 2 meses" value={profile.age} onChange={e => setProfile({...profile, age: e.target.value})} />
                  </div>
                  <div className="flex gap-2">
                    {['Niño', 'Niña'].map(s => (
                      <button key={s} onClick={() => setProfile({...profile, sex: s})} className={`flex-1 p-3 rounded-xl border text-sm font-medium transition-all ${profile.sex === s ? 'bg-teal-50 border-teal-500 text-teal-700' : 'bg-white border-slate-200 text-slate-600'}`}>{s}</button>
                    ))}
                  </div>
                  <div className="p-3 bg-slate-50 rounded-xl flex items-center justify-between">
                    <span className="text-sm text-slate-700">¿Va a la escuela o guardería?</span>
                    <input type="checkbox" className="w-5 h-5 accent-teal-600" checked={profile.attendsSchool} onChange={e => setProfile({...profile, attendsSchool: e.target.checked})} />
                  </div>
                </>
              )}

              {step === 2 && (
                <>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase">¿A qué edad gateó?</label>
                    <input type="text" className={inputClass} placeholder="Ej: 9 meses" value={profile.motorMilestones.crawledAt || ''} onChange={e => setProfile({...profile, motorMilestones: {...profile.motorMilestones, crawledAt: e.target.value}})} />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase">¿A qué edad caminó?</label>
                    <input type="text" className={inputClass} placeholder="Ej: 13 meses" value={profile.motorMilestones.walkedAt || ''} onChange={e => setProfile({...profile, motorMilestones: {...profile.motorMilestones, walkedAt: e.target.value}})} />
                  </div>
                  <div className="p-3 bg-slate-50 rounded-xl flex items-center justify-between">
                    <span className="text-sm text-slate-700">¿Camina de puntitas frecuentemente?</span>
                    <input type="checkbox" className="w-5 h-5 accent-teal-600" checked={profile.motorMilestones.toesWalking} onChange={e => setProfile({...profile, motorMilestones: {...profile.motorMilestones, toesWalking: e.target.checked}})} />
                  </div>
                  <div className="p-3 bg-slate-50 rounded-xl flex items-center justify-between">
                    <span className="text-sm text-slate-700">¿Corre y salta con facilidad?</span>
                    <input type="checkbox" className="w-5 h-5 accent-teal-600" checked={profile.motorMilestones.runsAndJumps} onChange={e => setProfile({...profile, motorMilestones: {...profile.motorMilestones, runsAndJumps: e.target.checked}})} />
                  </div>
                </>
              )}

              {step === 3 && (
                <>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase">¿Cuántas palabras dice aprox?</label>
                    <input type="text" className={inputClass} placeholder="Ej: 50+, pocas, solo mamá/papá" value={profile.language.wordCount} onChange={e => setProfile({...profile, language: {...profile.language, wordCount: e.target.value}})} />
                  </div>
                  <div className="p-3 bg-slate-50 rounded-xl flex items-center justify-between">
                    <span className="text-sm text-slate-700">¿Une palabras en frases?</span>
                    <input type="checkbox" className="w-5 h-5 accent-teal-600" checked={profile.language.sentenceFormation} onChange={e => setProfile({...profile, language: {...profile.language, sentenceFormation: e.target.checked}})} />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-500 uppercase">Dificultad con sonidos específicos:</label>
                    <div className="flex gap-2">
                      {['S', 'R', 'Z', 'L'].map(l => (
                        <button key={l} onClick={() => togglePhonetic(l)} className={`w-12 h-12 rounded-xl border flex items-center justify-center font-bold transition-all ${profile.language.phoneticDifficulties.includes(l) ? 'bg-teal-50 border-teal-500 text-teal-700 shadow-sm' : 'bg-white text-slate-400 border-slate-200'}`}>{l}</button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase">¿Se le entiende cuando habla?</label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        {v: 'clear', l: 'Muy bien'},
                        {v: 'partial', l: 'Regular'},
                        {v: 'low', l: 'Poco'}
                      ].map(opt => (
                        <button key={opt.v} onClick={() => setProfile({...profile, language: {...profile.language, intelligibility: opt.v as any}})} className={`p-2 rounded-lg border text-xs font-medium ${profile.language.intelligibility === opt.v ? 'bg-teal-50 border-teal-500 text-teal-700' : 'bg-white text-slate-500 border-slate-200'}`}>
                          {opt.l}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {step === 4 && (
                <>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase">Frecuencia de berrinches</label>
                    <select className={inputClass} value={profile.behavior.tantrums} onChange={e => setProfile({...profile, behavior: {...profile.behavior, tantrums: e.target.value as any}})}>
                      <option value="rare">Poco frecuente / Normal</option>
                      <option value="frequent">Frecuente / Diario</option>
                      <option value="extreme">Intenso / Muy difícil de calmar</option>
                    </select>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-xl flex items-center justify-between">
                    <span className="text-sm text-slate-700">¿Tiene conductas de "bebé" (regresiones)?</span>
                    <input type="checkbox" className="w-5 h-5 accent-teal-600" checked={profile.behavior.regressions} onChange={e => setProfile({...profile, behavior: {...profile.behavior, regressions: e.target.checked}})} />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase">Tolerancia a la frustración</label>
                    <div className="flex gap-2">
                      {['low', 'medium', 'high'].map(val => (
                        <button key={val} onClick={() => setProfile({...profile, behavior: {...profile.behavior, frustrationTolerance: val as any}})} className={`flex-1 p-3 rounded-xl border text-xs font-medium transition-all ${profile.behavior.frustrationTolerance === val ? 'bg-teal-50 border-teal-500 text-teal-700' : 'bg-white border-slate-200 text-slate-600'}`}>
                          {val === 'low' ? 'Baja' : val === 'medium' ? 'Media' : 'Alta'}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {step === 5 && (
                <>
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-500 uppercase">Preferencia de juego</label>
                    <div className="flex flex-col gap-2">
                      <button onClick={() => setProfile({...profile, behavior: {...profile.behavior, socialPreference: 'solo'}})} className={`p-4 rounded-xl border text-sm text-left flex items-center gap-3 ${profile.behavior.socialPreference === 'solo' ? 'bg-teal-50 border-teal-500 text-teal-700' : 'bg-white border-slate-200 text-slate-600'}`}>
                        <i className="fa-solid fa-user"></i>
                        Prefiere jugar solo/a
                      </button>
                      <button onClick={() => setProfile({...profile, behavior: {...profile.behavior, socialPreference: 'shared'}})} className={`p-4 rounded-xl border text-sm text-left flex items-center gap-3 ${profile.behavior.socialPreference === 'shared' ? 'bg-teal-50 border-teal-500 text-teal-700' : 'bg-white border-slate-200 text-slate-600'}`}>
                        <i className="fa-solid fa-users"></i>
                        Busca jugar con otros
                      </button>
                    </div>
                  </div>
                  <div className="p-4 bg-teal-50 rounded-2xl border border-teal-100 mt-2">
                    <p className="text-[11px] text-teal-700 leading-relaxed italic">
                      Nota: El juego simbólico (hacer como que cocina, cura a un peluche) es un hito importante a observar.
                    </p>
                  </div>
                </>
              )}

              {step === 6 && (
                <>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase">Consumo de Azúcar / Ultraprocesados</label>
                    <select className={inputClass} value={profile.habits.sugarConsumption} onChange={e => setProfile({...profile, habits: {...profile.habits, sugarConsumption: e.target.value as any}})}>
                      <option value="none">Nada o casi nada</option>
                      <option value="moderate">Moderado (ocasional)</option>
                      <option value="high">Frecuente / Todos los días</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase">Horas de pantallas al día (Promedio)</label>
                    <input type="number" className={inputClass} placeholder="Horas" value={profile.habits.screenTimeHours} onChange={e => setProfile({...profile, habits: {...profile.habits, screenTimeHours: e.target.value}})} />
                  </div>
                  <div className="p-3 bg-slate-50 rounded-xl flex items-center justify-between">
                    <span className="text-sm text-slate-700">¿Usa pantallas antes de dormir?</span>
                    <input type="checkbox" className="w-5 h-5 accent-teal-600" checked={profile.habits.nightScreens} onChange={e => setProfile({...profile, habits: {...profile.habits, nightScreens: e.target.checked}})} />
                  </div>
                </>
              )}

              {step === 7 && (
                <>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase">Disponibilidad para actividades en casa</label>
                    <select className={inputClass} value={profile.adultAvailability} onChange={e => setProfile({...profile, adultAvailability: e.target.value as any})}>
                      <option value="low">Poco tiempo (menos de 30 min)</option>
                      <option value="medium">Tiempo medio (30-60 min)</option>
                      <option value="high">Buena disponibilidad (+1 hora)</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase">¿Cómo te sientes hoy?</label>
                    <div className="grid grid-cols-2 gap-2">
                      {['Cansancio', 'Estrés', 'Culpa', 'Ansiedad', 'Confusión', 'Calma'].map(s => (
                        <button key={s} onClick={() => setProfile({...profile, adultEmotionalState: s})} className={`p-3 text-xs rounded-xl border transition-all ${profile.adultEmotionalState === s ? 'bg-teal-50 border-teal-500 text-teal-700 shadow-sm' : 'bg-white border-slate-200 text-slate-600'}`}>{s}</button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1 mt-4">
                    <label className="text-xs font-bold text-slate-500 uppercase">Tu nivel de experiencia</label>
                    <div className="flex gap-2">
                      <button onClick={() => setProfile({...profile, adultExperience: 'beginner'})} className={`flex-1 p-3 text-xs rounded-xl border transition-all ${profile.adultExperience === 'beginner' ? 'bg-teal-50 border-teal-500 text-teal-700' : 'bg-white border-slate-200'}`}>Principiante</button>
                      <button onClick={() => setProfile({...profile, adultExperience: 'intermediate'})} className={`flex-1 p-3 text-xs rounded-xl border transition-all ${profile.adultExperience === 'intermediate' ? 'bg-teal-50 border-teal-500 text-teal-700' : 'bg-white border-slate-200'}`}>Intermedio</button>
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="mt-8 flex items-center justify-between gap-4">
              <button onClick={handleBack} className={btnSecondary}>Volver</button>
              <button 
                onClick={step === 7 ? finish : handleNext} 
                className={btnPrimary}
                disabled={step === 1 && (!profile.childName || !profile.age)}
              >
                {step === 7 ? 'Finalizar Evaluación' : 'Continuar'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default Onboarding;
