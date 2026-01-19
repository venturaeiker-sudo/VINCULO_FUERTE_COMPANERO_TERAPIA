
import React, { useState, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { UserProfile, View, WeeklyPlan, CoachTip, User, AuthView, Activity } from './types';
import Layout from './components/Layout';
import Onboarding from './components/Onboarding';
import { analyzeAndGeneratePlan, getCoachingTips, getEduContent, getSupportResponse, generateActivityIllustration, generateTTS } from './services/geminiService';
import { authService } from './services/authService';
import { databaseService } from './services/databaseService';
import { supabase } from './lib/supabase';
import { GoogleGenAI, Modality, LiveServerMessage, Blob } from '@google/genai';

// Helper functions for audio encoding/decoding as per Gemini Live/TTS guidelines
function decode(base64: string) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

function encode(bytes: Uint8Array) {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number,
  numChannels: number,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

function createBlob(data: Float32Array): Blob {
  const l = data.length;
  const int16 = new Int16Array(l);
  for (let i = 0; i < l; i++) {
    int16[i] = data[i] * 32768;
  }
  return {
    data: encode(new Uint8Array(int16.buffer)),
    mimeType: 'audio/pcm;rate=16000',
  };
}

const LoadingOverlay = ({ message = "Preparando todo con cariño..." }: { message?: string }) => (
  <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-white/80 backdrop-blur-sm transition-all animate-fadeIn">
    <div className="relative">
      <div className="w-16 h-16 border-4 border-teal-100 border-t-teal-600 rounded-full animate-spin"></div>
      <div className="absolute inset-0 flex items-center justify-center">
        <i className="fa-solid fa-heart text-teal-600 animate-pulse"></i>
      </div>
    </div>
    <p className="mt-4 text-slate-600 font-medium animate-pulse text-sm text-center px-4 max-w-xs">{message}</p>
  </div>
);

const App = () => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authView, setAuthView] = useState<AuthView>('login');
  const [view, setView] = useState<View>('dashboard');
  const [weeklyPlan, setWeeklyPlan] = useState<WeeklyPlan | null>(null);
  const [coachingTips, setCoachingTips] = useState<CoachTip[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState("");
  const [imageGeneratingIds, setImageGeneratingIds] = useState<Set<string>>(new Set());
  const [audioPlayingId, setAudioPlayingId] = useState<string | null>(null);
  const [reminderConfigId, setReminderConfigId] = useState<string | null>(null);
  
  const [supportMessages, setSupportMessages] = useState<{role: 'user' | 'ai', text: string}[]>([]);
  const [supportInput, setSupportInput] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [eduContent, setEduContent] = useState<string>('');
  const [eduLoading, setEduLoading] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');

  const audioContextRef = useRef<AudioContext | null>(null);
  const currentAudioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const liveSessionRef = useRef<any>(null);
  const inputAudioContextRef = useRef<AudioContext | null>(null);
  const notifiedActivitiesRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const checkSession = async () => {
      if (supabase) {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user) {
          setCurrentUser({
            id: session.user.id,
            email: session.user.email!,
            name: session.user.user_metadata.full_name || 'Usuario',
            createdAt: new Date(session.user.created_at).getTime(),
            role: session.user.user_metadata.role || 'user'
          });
        }
      } else {
        const user = authService.getCurrentUser();
        if (user) setCurrentUser(user);
      }
    };
    checkSession();
  }, []);

  useEffect(() => {
    const fetchData = async () => {
      if (currentUser) {
        setLoading(true);
        setLoadingMessage("Sincronizando tus datos...");
        try {
          const userProfile = await databaseService.getProfile(currentUser.id);
          setProfile(userProfile);
          
          const savedPlan = await databaseService.getPlan(currentUser.id);
          if (savedPlan) {
            setWeeklyPlan(savedPlan);
            generateAllMissingIllustrations(savedPlan, currentUser.id);
          }
        } catch (err) {
          console.error("Error fetching data:", err);
        } finally {
          setLoading(false);
        }
      }
    };
    fetchData();
  }, [currentUser]);

  useEffect(() => {
    if (profile && currentUser && !weeklyPlan && !loading) {
      loadWeeklyPlan();
      loadCoaching();
    }
  }, [profile, currentUser]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (!weeklyPlan) return;
      
      const now = new Date();
      const currentDay = now.toLocaleDateString('es-ES', { weekday: 'long' }).toLowerCase();
      const currentTime = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;

      weeklyPlan.schedule.forEach((dayPlan) => {
        if (dayPlan.day.toLowerCase().includes(currentDay)) {
          dayPlan.activities.forEach((act, idx) => {
            const actId = `${dayPlan.day}-${idx}`;
            if (act.reminderTime === currentTime && !notifiedActivitiesRef.current.has(actId)) {
              triggerReminder(act);
              notifiedActivitiesRef.current.add(actId);
            }
          });
        }
      });
    }, 30000);

    return () => clearInterval(interval);
  }, [weeklyPlan]);

  const triggerReminder = (activity: Activity) => {
    if ("Notification" in window && Notification.permission === "granted") {
      new Notification("Recordatorio: Vínculo Fuerte", {
        body: `Es hora de: ${activity.title}`,
        icon: "/favicon.ico"
      });
    }
    alert(`🔔 Recordatorio: Es hora de realizar la actividad "${activity.title}" con ${profile?.childName}.`);
  };

  const requestNotificationPermission = async () => {
    if ("Notification" in window) {
      const permission = await Notification.requestPermission();
      return permission === "granted";
    }
    return false;
  };

  const handleToggleComplete = async (dIdx: number, aIdx: number) => {
    if (!weeklyPlan || !currentUser) return;
    
    const newPlan = JSON.parse(JSON.stringify(weeklyPlan));
    const currentStatus = newPlan.schedule[dIdx].activities[aIdx].completed || false;
    newPlan.schedule[dIdx].activities[aIdx].completed = !currentStatus;
    
    setWeeklyPlan(newPlan);
    await databaseService.savePlan(currentUser.id, newPlan);
  };

  const handleSetReminder = async (dIdx: number, aIdx: number, time: string) => {
    if (!weeklyPlan || !currentUser) return;
    await requestNotificationPermission();

    const newPlan = JSON.parse(JSON.stringify(weeklyPlan));
    newPlan.schedule[dIdx].activities[aIdx].reminderTime = time;
    
    setWeeklyPlan(newPlan);
    setReminderConfigId(null);
    await databaseService.savePlan(currentUser.id, newPlan);
  };

  const generateAllMissingIllustrations = async (plan: WeeklyPlan, userId: string) => {
    const updatedPlan = JSON.parse(JSON.stringify(plan));
    let hasChanges = false;

    const missing = [];
    for (let dIdx = 0; dIdx < updatedPlan.schedule.length; dIdx++) {
      for (let aIdx = 0; aIdx < updatedPlan.schedule[dIdx].activities.length; aIdx++) {
        const act = updatedPlan.schedule[dIdx].activities[aIdx];
        if (!act.imageUrl) {
          missing.push({ dIdx, aIdx, title: act.title, description: act.description });
        }
      }
    }

    if (missing.length === 0) return;

    for (const item of missing) {
      const actId = `${item.dIdx}-${item.aIdx}`;
      setImageGeneratingIds(prev => new Set(prev).add(actId));
      
      try {
        const imageUrl = await generateActivityIllustration(item.title, item.description);
        updatedPlan.schedule[item.dIdx].activities[item.aIdx].imageUrl = imageUrl;
        hasChanges = true;
        
        setWeeklyPlan(prev => {
          if (!prev) return null;
          const newPlan = JSON.parse(JSON.stringify(prev));
          newPlan.schedule[item.dIdx].activities[item.aIdx].imageUrl = imageUrl;
          return newPlan;
        });

        await new Promise(resolve => setTimeout(resolve, 1000));
      } catch (e: any) {
        console.error(`Error generating image:`, e);
        if (e?.message?.includes('429')) break;
      } finally {
        setImageGeneratingIds(prev => {
          const next = new Set(prev);
          next.delete(actId);
          return next;
        });
      }
    }

    if (hasChanges) {
      await databaseService.savePlan(userId, updatedPlan);
    }
  };

  const loadWeeklyPlan = async () => {
    if (!profile || !currentUser) return;
    setLoading(true);
    setLoadingMessage("Diseñando un plan a tu medida con IA...");
    try {
      const plan = await analyzeAndGeneratePlan(profile);
      setWeeklyPlan(plan);
      await databaseService.savePlan(currentUser.id, plan);
      generateAllMissingIllustrations(plan, currentUser.id);
    } catch (e: any) {
      console.error("Error generating plan:", e);
      alert("Estamos teniendo mucha demanda. Por favor, intenta de nuevo en unos minutos.");
    } finally {
      setLoading(false);
    }
  };

  const loadCoaching = async () => {
    if (!profile) return;
    try {
      const tips = await getCoachingTips(profile);
      setCoachingTips(tips);
    } catch (e) {
      console.error("Coaching loading failed:", e);
    }
  };

  const playPhrase = async (text: string, id: string) => {
    if (audioPlayingId === id) {
      if (currentAudioSourceRef.current) {
        try { currentAudioSourceRef.current.stop(); } catch (e) {}
        currentAudioSourceRef.current = null;
      }
      setAudioPlayingId(null);
      return;
    }
    
    if (currentAudioSourceRef.current) {
      try { currentAudioSourceRef.current.stop(); } catch (e) {}
      currentAudioSourceRef.current = null;
    }

    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    }
    if (audioContextRef.current.state === 'suspended') {
      await audioContextRef.current.resume();
    }

    setAudioPlayingId(id);
    try {
      const base64Audio = await generateTTS(text);
      const audioBuffer = await decodeAudioData(
        decode(base64Audio),
        audioContextRef.current,
        24000,
        1
      );
      const source = audioContextRef.current.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(audioContextRef.current.destination);
      
      currentAudioSourceRef.current = source;
      
      source.onended = () => {
        if (currentAudioSourceRef.current === source) {
           setAudioPlayingId(null);
           currentAudioSourceRef.current = null;
        }
      };
      source.start();
    } catch (e: any) {
      console.error("Error playing TTS:", e);
      setAudioPlayingId(null);
      currentAudioSourceRef.current = null;
    }
  };

  const toggleVoiceRecording = async () => {
    if (isRecording) {
      if (liveSessionRef.current) {
        liveSessionRef.current.close();
        liveSessionRef.current = null;
      }
      if (inputAudioContextRef.current) {
        inputAudioContextRef.current.close();
        inputAudioContextRef.current = null;
      }
      setIsRecording(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY || "" });
      
      inputAudioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      
      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-12-2025',
        callbacks: {
          onopen: () => {
            setIsRecording(true);
            const source = inputAudioContextRef.current!.createMediaStreamSource(stream);
            const scriptProcessor = inputAudioContextRef.current!.createScriptProcessor(4096, 1, 1);
            
            scriptProcessor.onaudioprocess = (event) => {
              const inputData = event.inputBuffer.getChannelData(0);
              const pcmBlob = createBlob(inputData);
              sessionPromise.then(session => {
                session.sendRealtimeInput({ media: pcmBlob });
              });
            };
            
            source.connect(scriptProcessor);
            scriptProcessor.connect(inputAudioContextRef.current!.destination);
          },
          onmessage: async (message: LiveServerMessage) => {
            if (message.serverContent?.inputTranscription) {
              setSupportInput(prev => prev + message.serverContent!.inputTranscription!.text);
            }
          },
          onerror: (e) => {
            console.error("Live API error:", e);
            setIsRecording(false);
          },
          onclose: () => setIsRecording(false)
        },
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          systemInstruction: "Transcribe exactamente lo que el usuario diga para un chat de apoyo emocional."
        }
      });
      
      liveSessionRef.current = await sessionPromise;
    } catch (err) {
      console.error("Error starting voice input:", err);
      alert("No se pudo acceder al micrófono.");
    }
  };

  const handleSupportSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supportInput.trim() || !profile) return;
    
    const userMsg = supportInput;
    setSupportInput('');
    setSupportMessages(prev => [...prev, {role: 'user', text: userMsg}]);
    
    try {
      const resp = await getSupportResponse(userMsg, profile);
      setSupportMessages(prev => [...prev, {role: 'ai', text: resp}]);
    } catch (e) {
      setSupportMessages(prev => [...prev, {role: 'ai', text: "Lo siento, tuve un problema conectando con mi sistema de apoyo emocional."}]);
    }
  };

  const fetchEdu = async (topic: string) => {
    setEduLoading(true);
    try {
      const content = await getEduContent(topic);
      setEduContent(content);
    } catch (e) {
      setEduContent("Error al cargar contenido educativo.");
    } finally {
      setEduLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const user = await authService.login(email, password);
      setCurrentUser(user);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const user = await authService.register(email, password, name);
      setCurrentUser(user);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const onProfileComplete = async (newProfile: UserProfile) => {
    if (!currentUser) return;
    setLoading(true);
    setLoadingMessage("Guardando tu perfil y analizando necesidades...");
    try {
      await databaseService.saveProfile(currentUser.id, newProfile);
      setProfile(newProfile);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    await authService.logout();
    setCurrentUser(null);
    setProfile(null);
    setWeeklyPlan(null);
  };

  const promoteToMaster = () => {
    if (!currentUser) return;
    const masterUser = { ...currentUser, role: 'master' as const };
    setCurrentUser(masterUser);
    localStorage.setItem('vinculo_fuerte_user', JSON.stringify(masterUser));
    alert("¡Felicidades! Ahora tienes privilegios de Usuario Maestro.");
  };

  if (!currentUser) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-3xl shadow-xl w-full max-w-md border border-slate-100">
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold text-teal-600 mb-2">Vínculo Fuerte</h1>
            <p className="text-slate-500 text-sm">Tu compañero en la crianza y el desarrollo</p>
          </div>
          
          <form onSubmit={authView === 'login' ? handleLogin : handleRegister} className="space-y-4">
            {authView === 'register' && (
              <input 
                className="w-full p-4 rounded-2xl border border-slate-200 focus:ring-2 focus:ring-teal-500 outline-none" 
                placeholder="Nombre completo" 
                value={name} 
                onChange={e => setName(e.target.value)} 
                required 
              />
            )}
            <input 
              className="w-full p-4 rounded-2xl border border-slate-200 focus:ring-2 focus:ring-teal-500 outline-none" 
              placeholder="Email" 
              type="email" 
              value={email} 
              onChange={e => setEmail(e.target.value)} 
              required 
            />
            <input 
              className="w-full p-4 rounded-2xl border border-slate-200 focus:ring-2 focus:ring-teal-500 outline-none" 
              placeholder="Contraseña" 
              type="password" 
              value={password} 
              onChange={e => setPassword(e.target.value)} 
              required 
            />
            <button className="w-full bg-teal-600 hover:bg-teal-700 text-white font-bold py-4 rounded-2xl shadow-lg transition-all active:scale-95">
              {authView === 'login' ? 'Iniciar Sesión' : 'Crear Cuenta'}
            </button>
          </form>

          <div className="mt-6 text-center">
            <button 
              onClick={() => setAuthView(authView === 'login' ? 'register' : 'login')}
              className="text-teal-600 font-medium text-sm hover:underline"
            >
              {authView === 'login' ? '¿No tienes cuenta? Regístrate' : '¿Ya tienes cuenta? Inicia sesión'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!profile || !profile.onboarded) {
    return <Onboarding onComplete={onProfileComplete} />;
  }

  return (
    <Layout activeView={view} setView={setView} onboarded={profile.onboarded} currentUser={currentUser}>
      {loading && <LoadingOverlay message={loadingMessage} />}
      
      {view === 'dashboard' && (
        <div className="space-y-6 animate-fadeIn">
          <div className={`${currentUser.role === 'master' ? 'bg-indigo-600' : 'bg-teal-600'} rounded-3xl p-8 text-white shadow-lg relative overflow-hidden transition-colors`}>
            <div className="relative z-10">
              <div className="flex items-center gap-2 mb-2">
                <h2 className="text-2xl font-bold">¡Hola, {currentUser.name}!</h2>
                {currentUser.role === 'master' && <i className="fa-solid fa-crown text-amber-400"></i>}
              </div>
              <p className="text-white opacity-90">Hoy es un buen día para fortalecer el vínculo con {profile.childName}.</p>
            </div>
            <i className="fa-solid fa-seedling absolute -right-4 -bottom-4 text-8xl opacity-20"></i>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
              <h3 className="font-bold text-slate-800 mb-4 flex items-center gap-2">
                <i className="fa-solid fa-star text-amber-500"></i>
                Áreas de Enfoque
              </h3>
              <div className="space-y-3">
                {weeklyPlan?.prioritizedAreas.map((area, idx) => (
                  <div key={idx} className="p-4 bg-slate-50 rounded-2xl flex items-center justify-between group hover:bg-teal-50 transition-colors">
                    <div className="flex flex-col">
                      <span className="text-sm font-bold text-slate-700">{area.area}</span>
                      <span className="text-[10px] text-slate-500">{area.description}</span>
                    </div>
                    <span className={`text-[10px] font-bold uppercase px-2 py-1 rounded-full whitespace-nowrap ${
                      area.status === 'fortalecer' ? 'bg-indigo-100 text-indigo-700' :
                      area.status === 'estimular' ? 'bg-emerald-100 text-emerald-700' : 'bg-orange-100 text-orange-700'
                    }`}>{area.status}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm flex flex-col justify-center items-center text-center">
              <div className="w-16 h-16 bg-teal-50 rounded-full flex items-center justify-center text-teal-600 mb-4">
                <i className="fa-solid fa-calendar-day text-2xl"></i>
              </div>
              <h3 className="font-bold text-slate-800 mb-1">Tu Plan Semanal</h3>
              <p className="text-slate-500 text-sm mb-4">Hemos preparado actividades personalizadas para hoy.</p>
              <button onClick={() => setView('plan')} className="bg-teal-600 text-white px-6 py-2 rounded-xl text-sm font-bold shadow-md hover:bg-teal-700 transition-all">Ver plan completo</button>
            </div>
          </div>
        </div>
      )}

      {view === 'plan' && (
        <div className="space-y-8 animate-fadeIn">
          <header className="flex justify-between items-center">
            <div>
              <h2 className="text-2xl font-bold text-slate-800">Plan de Actividades</h2>
              <p className="text-slate-500 text-sm">Diseñado para la disponibilidad de {profile.childName}.</p>
            </div>
            <button onClick={loadWeeklyPlan} className="p-3 text-teal-600 hover:bg-teal-50 rounded-full transition-colors">
              <i className="fa-solid fa-rotate"></i>
            </button>
          </header>

          <div className="space-y-12">
            {weeklyPlan?.schedule.map((dayPlan, dIdx) => (
              <div key={dIdx} className="space-y-4">
                <h3 className="text-lg font-bold text-slate-700 flex items-center gap-3">
                   <span className="w-8 h-8 bg-teal-600 text-white rounded-lg flex items-center justify-center text-xs">{dayPlan.day[0]}</span>
                   {dayPlan.day}
                </h3>
                <div className="grid grid-cols-1 gap-4">
                  {dayPlan.activities.map((act, aIdx) => {
                    const actId = `${dIdx}-${aIdx}`;
                    const isGenerating = imageGeneratingIds.has(actId);
                    const isConfiguringReminder = reminderConfigId === actId;
                    const isCompleted = act.completed || false;
                    
                    return (
                      <div key={aIdx} className={`bg-white rounded-3xl border shadow-sm p-4 flex flex-col md:flex-row gap-6 hover:shadow-md transition-all relative ${isCompleted ? 'border-emerald-200' : 'border-slate-100'}`}>
                        {isCompleted && (
                          <div className="absolute top-2 right-2 w-8 h-8 bg-emerald-500 text-white rounded-full flex items-center justify-center shadow-lg z-10 animate-bounce">
                            <i className="fa-solid fa-check"></i>
                          </div>
                        )}
                        <div className="w-full md:w-48 h-48 bg-slate-100 rounded-2xl overflow-hidden relative flex-shrink-0">
                          {act.imageUrl ? (
                            <img src={act.imageUrl} alt={act.title} className={`w-full h-full object-cover transition-opacity ${isCompleted ? 'opacity-50' : 'opacity-100'}`} />
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 p-4 text-center">
                              {isGenerating ? (
                                <>
                                  <i className="fa-solid fa-wand-magic-sparkles text-2xl mb-2 animate-bounce"></i>
                                  <span className="text-[10px] uppercase font-bold tracking-tighter">Ilustrando...</span>
                                </>
                              ) : (
                                <>
                                  <i className="fa-solid fa-image text-2xl mb-2 opacity-20"></i>
                                  <span className="text-[10px] uppercase font-bold tracking-tighter">Imagen pendiente</span>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                        <div className="flex-1 flex flex-col">
                          <div className="flex justify-between items-start mb-2">
                            <span className="text-[10px] font-bold text-teal-600 uppercase bg-teal-50 px-2 py-1 rounded-full">{act.type}</span>
                            <div className="flex items-center gap-2">
                              {act.reminderTime && (
                                <span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-2 py-1 rounded-full flex items-center gap-1">
                                  <i className="fa-solid fa-bell"></i>
                                  {act.reminderTime}
                                </span>
                              )}
                              <span className="text-xs font-medium text-slate-500 flex items-center gap-1">
                                <i className="fa-solid fa-clock opacity-50"></i>
                                {act.duration}
                              </span>
                            </div>
                          </div>
                          <h4 className={`font-bold text-lg mb-2 ${isCompleted ? 'text-slate-400 line-through' : 'text-slate-800'}`}>{act.title}</h4>
                          <p className={`text-sm leading-relaxed flex-1 ${isCompleted ? 'text-slate-400' : 'text-slate-600'}`}>{act.description}</p>
                          
                          <div className="mt-4 flex gap-2">
                            <button 
                              onClick={() => handleToggleComplete(dIdx, aIdx)}
                              className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all shadow-sm ${
                                isCompleted 
                                ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200' 
                                : 'bg-teal-600 text-white hover:bg-teal-700 active:scale-95'
                              }`}
                            >
                              <i className={`fa-solid ${isCompleted ? 'fa-circle-check' : 'fa-check'} mr-2`}></i>
                              {isCompleted ? '¡Logrado!' : 'Marcar completado'}
                            </button>
                            <button 
                              onClick={() => setReminderConfigId(isConfiguringReminder ? null : actId)}
                              className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all ${
                                act.reminderTime ? 'bg-indigo-50 text-indigo-600 border-indigo-100' : 'bg-slate-50 text-slate-500 border-slate-100'
                              }`}
                            >
                              <i className={`fa-solid ${act.reminderTime ? 'fa-bell' : 'fa-bell-slash'} mr-2`}></i>
                              {act.reminderTime ? 'Cambiar Hora' : 'Recordatorio'}
                            </button>
                          </div>

                          {isConfiguringReminder && (
                            <div className="absolute top-4 right-4 bg-white shadow-2xl border border-slate-200 p-4 rounded-2xl z-20 animate-slideInRight">
                              <h5 className="text-xs font-bold text-slate-800 mb-2">Programar Recordatorio</h5>
                              <input 
                                type="time" 
                                className="w-full p-2 border border-slate-200 rounded-lg text-sm mb-2 outline-none focus:ring-2 focus:ring-teal-500"
                                onChange={(e) => handleSetReminder(dIdx, aIdx, e.target.value)}
                                defaultValue={act.reminderTime}
                              />
                              <button onClick={() => setReminderConfigId(null)} className="text-[10px] text-rose-500 font-bold w-full">Cancelar</button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {view === 'coach' && (
        <div className="space-y-6 animate-fadeIn">
          <header>
            <h2 className="text-2xl font-bold text-slate-800">Entrenador de Vínculo</h2>
            <p className="text-slate-500 text-sm">Situaciones reales, soluciones empáticas.</p>
          </header>

          <div className="space-y-6">
            {coachingTips.length > 0 ? coachingTips.map((tip, idx) => (
              <div key={idx} className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-4">
                <div className="flex items-center gap-3 text-slate-800">
                  <div className="w-10 h-10 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-600">
                    <i className="fa-solid fa-lightbulb"></i>
                  </div>
                  <h3 className="font-bold">{tip.scenario}</h3>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-emerald-50 p-4 rounded-2xl border border-emerald-100 relative group">
                    <span className="text-[10px] font-bold text-emerald-700 uppercase mb-2 block">Qué decir</span>
                    <p className="text-sm text-emerald-900 font-medium italic mb-2">"{tip.whatToSay}"</p>
                    <button 
                      onClick={() => playPhrase(tip.whatToSay, `say-${idx}`)}
                      className={`absolute right-4 bottom-4 w-10 h-10 rounded-full flex items-center justify-center transition-all ${
                        audioPlayingId === `say-${idx}` ? 'bg-emerald-600 text-white animate-pulse' : 'bg-white text-emerald-600 shadow-sm hover:scale-110'
                      }`}
                      aria-label="Escuchar frase recomendada"
                    >
                      <i className={`fa-solid ${audioPlayingId === `say-${idx}` ? 'fa-stop' : 'fa-volume-high'}`}></i>
                    </button>
                  </div>
                  
                  <div className="bg-rose-50 p-4 rounded-2xl border border-rose-100 relative group">
                    <span className="text-[10px] font-bold text-rose-700 uppercase mb-2 block">Qué evitar</span>
                    <p className="text-sm text-rose-900 italic mb-2">"{tip.whatToAvoid}"</p>
                    <button 
                      onClick={() => playPhrase(tip.whatToAvoid, `avoid-${idx}`)}
                      className={`absolute right-4 bottom-4 w-10 h-10 rounded-full flex items-center justify-center transition-all ${
                        audioPlayingId === `avoid-${idx}` ? 'bg-rose-600 text-white animate-pulse' : 'bg-white text-rose-600 shadow-sm hover:scale-110'
                      }`}
                      aria-label="Escuchar frase a evitar"
                    >
                      <i className={`fa-solid ${audioPlayingId === `avoid-${idx}` ? 'fa-stop' : 'fa-volume-high'}`}></i>
                    </button>
                  </div>
                </div>

                <div className="pt-2">
                  <p className="text-xs text-slate-500 leading-relaxed">
                    <span className="font-bold text-slate-700">Por qué funciona:</span> {tip.reasoning}
                  </p>
                </div>
              </div>
            )) : (
              <div className="text-center py-20 bg-white rounded-3xl border border-slate-100 text-slate-400">
                <i className="fa-solid fa-hourglass text-3xl mb-4 animate-spin opacity-20"></i>
                <p className="text-sm">Generando tus consejos personalizados...</p>
              </div>
            )}
          </div>
        </div>
      )}

      {view === 'admin' && currentUser.role === 'master' && (
        <div className="space-y-6 animate-fadeIn">
          <header className="flex justify-between items-center">
            <div>
              <h2 className="text-2xl font-bold text-indigo-900">Panel Maestro</h2>
              <p className="text-slate-500 text-sm">Control central del sistema Vínculo Fuerte.</p>
            </div>
            <div className="px-4 py-2 bg-amber-100 text-amber-700 rounded-xl text-xs font-bold uppercase tracking-widest flex items-center gap-2">
              <i className="fa-solid fa-crown"></i>
              Acceso Root
            </div>
          </header>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
              <span className="text-slate-500 text-[10px] font-bold uppercase mb-2 block tracking-widest">Usuarios Activos</span>
              <div className="flex items-center justify-between">
                 <span className="text-3xl font-bold text-slate-800">1,284</span>
                 <i className="fa-solid fa-users text-teal-500 text-2xl opacity-20"></i>
              </div>
            </div>
            <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
              <span className="text-slate-500 text-[10px] font-bold uppercase mb-2 block tracking-widest">Planes de IA</span>
              <div className="flex items-center justify-between">
                 <span className="text-3xl font-bold text-slate-800">9,542</span>
                 <i className="fa-solid fa-brain text-indigo-500 text-2xl opacity-20"></i>
              </div>
            </div>
            <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
              <span className="text-slate-500 text-[10px] font-bold uppercase mb-2 block tracking-widest">Audio Generado</span>
              <div className="flex items-center justify-between">
                 <span className="text-3xl font-bold text-slate-800">45h 12m</span>
                 <i className="fa-solid fa-waveform-lines text-rose-500 text-2xl opacity-20"></i>
              </div>
            </div>
          </div>
        </div>
      )}

      {view === 'edu' && (
        <div className="space-y-6 animate-fadeIn">
          <header>
            <h2 className="text-2xl font-bold text-slate-800">Psicoeducación</h2>
            <p className="text-slate-500 text-sm">Aprende sobre el desarrollo de tu hijo/a.</p>
          </header>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              {id: 'puntas', label: 'Caminar de puntitas', icon: 'fa-shoe-prints'},
              {id: 'azucar', label: 'Impacto del azúcar', icon: 'fa-ice-cream'},
              {id: 'pantallas', label: 'Pantallas y sueño', icon: 'fa-mobile-screen'},
              {id: 'berrinches', label: 'Manejo de berrinches', icon: 'fa-face-frown-open'},
              {id: 'sensorial', label: 'Sistema sensorial', icon: 'fa-hand-dots'},
              {id: 'juego', label: 'Juego simbólico', icon: 'fa-chess-knight'},
              {id: 'lenguaje', label: 'Estimulación del habla', icon: 'fa-comment-dots'},
              {id: 'apego', label: 'Vínculo seguro', icon: 'fa-people-pulling'},
            ].map(topic => (
              <button 
                key={topic.id}
                onClick={() => fetchEdu(topic.label)}
                className="bg-white p-4 rounded-3xl border border-slate-100 shadow-sm hover:border-teal-500 transition-all flex flex-col items-center text-center gap-3 group"
              >
                <div className="w-12 h-12 bg-slate-50 rounded-2xl flex items-center justify-center text-slate-400 group-hover:bg-teal-50 group-hover:text-teal-600 transition-colors">
                  <i className={`fa-solid ${topic.icon} text-xl`}></i>
                </div>
                <span className="text-[11px] font-bold text-slate-600">{topic.label}</span>
              </button>
            ))}
          </div>

          <div className="bg-white p-8 rounded-3xl border border-slate-100 shadow-sm min-h-[300px] relative">
            {eduLoading ? (
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-8 h-8 border-2 border-teal-100 border-t-teal-600 rounded-full animate-spin"></div>
              </div>
            ) : eduContent ? (
              <div className="prose prose-slate max-w-none">
                <h3 className="font-bold text-slate-800 text-xl mb-4 border-b pb-2 flex items-center gap-2">
                  <i className="fa-solid fa-book-open text-teal-600"></i>
                  Artículo Educativo
                </h3>
                <p className="text-slate-600 leading-relaxed whitespace-pre-wrap">{eduContent}</p>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-slate-300 opacity-50 py-12">
                <i className="fa-solid fa-arrow-up text-3xl mb-4"></i>
                <p className="text-sm font-medium">Selecciona un tema para leer</p>
              </div>
            )}
          </div>
        </div>
      )}

      {view === 'support' && (
        <div className="h-[calc(100vh-180px)] md:h-[calc(100vh-140px)] flex flex-col animate-fadeIn">
          <header className="mb-6">
            <h2 className="text-2xl font-bold text-slate-800">Espacio de Apoyo</h2>
            <p className="text-slate-500 text-sm">Tu bienestar también importa.</p>
          </header>

          <div className="flex-1 bg-white rounded-3xl border border-slate-100 shadow-sm flex flex-col overflow-hidden">
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {supportMessages.length === 0 && (
                <div className="flex flex-col items-center justify-center h-full text-center space-y-4 opacity-50 px-12">
                  <div className="w-16 h-16 bg-teal-50 rounded-full flex items-center justify-center text-teal-600">
                    <i className="fa-solid fa-heart text-2xl"></i>
                  </div>
                  <p className="text-sm text-slate-500">¿Cómo te sientes hoy? Estoy aquí para escucharte y validarte, sin juzgar.</p>
                </div>
              )}
              {supportMessages.map((msg, i) => (
                <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[80%] p-4 rounded-2xl text-sm ${
                    msg.role === 'user' 
                      ? 'bg-teal-600 text-white rounded-tr-none shadow-md' 
                      : 'bg-slate-50 text-slate-700 rounded-tl-none border border-slate-100'
                  }`}>
                    {msg.text}
                  </div>
                </div>
              ))}
            </div>
            
            <form onSubmit={handleSupportSend} className="p-4 bg-slate-50 border-t border-slate-100 flex flex-col gap-2">
              <div className="flex gap-2">
                <input 
                  type="text" 
                  placeholder={isRecording ? "Dictando..." : "Escribe cómo te sientes..."}
                  className="flex-1 bg-white p-4 rounded-2xl border border-slate-200 focus:ring-2 focus:ring-teal-500 outline-none text-sm"
                  value={supportInput}
                  onChange={e => setSupportInput(e.target.value)}
                />
                <button 
                  type="button"
                  onClick={toggleVoiceRecording}
                  className={`w-12 h-12 rounded-2xl shadow-lg flex items-center justify-center transition-all ${
                    isRecording ? 'bg-rose-600 text-white animate-pulse' : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                  }`}
                >
                  <i className={`fa-solid ${isRecording ? 'fa-stop' : 'fa-microphone'}`}></i>
                </button>
                <button 
                  type="submit"
                  className="w-12 h-12 bg-teal-600 text-white rounded-2xl shadow-lg flex items-center justify-center active:scale-95 transition-all disabled:opacity-50"
                  disabled={!supportInput.trim()}
                >
                  <i className="fa-solid fa-paper-plane"></i>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {view === 'profile' && (
        <div className="space-y-6 animate-fadeIn">
          <header>
            <h2 className="text-2xl font-bold text-slate-800">Configuración</h2>
          </header>

          <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="p-8 border-b border-slate-50 flex items-center gap-6">
              <div className={`w-20 h-20 ${currentUser.role === 'master' ? 'bg-indigo-100 text-indigo-600' : 'bg-teal-100 text-teal-600'} rounded-full flex items-center justify-center text-3xl font-bold`}>
                {currentUser.name[0].toUpperCase()}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-xl font-bold text-slate-800">{currentUser.name}</h3>
                  {currentUser.role === 'master' && <i className="fa-solid fa-crown text-amber-500 text-sm"></i>}
                </div>
                <p className="text-slate-500 text-sm">{currentUser.email}</p>
              </div>
            </div>

            <div className="p-4 space-y-2">
              <button onClick={() => setProfile(null)} className="w-full text-left p-4 rounded-2xl hover:bg-slate-50 flex items-center justify-between text-slate-700">
                <div className="flex items-center gap-3"><i className="fa-solid fa-redo text-slate-400"></i><span>Repetir Evaluación</span></div>
              </button>
              <button onClick={requestNotificationPermission} className="w-full text-left p-4 rounded-2xl hover:bg-slate-50 flex items-center justify-between text-slate-700">
                <div className="flex items-center gap-3"><i className="fa-solid fa-bell text-slate-400"></i><span>Permisos de Notificación</span></div>
              </button>
              {currentUser.role !== 'master' && (
                <button onClick={promoteToMaster} className="w-full text-left p-4 rounded-2xl hover:bg-amber-50 flex items-center justify-between text-amber-700 font-bold">
                  <div className="flex items-center gap-3"><i className="fa-solid fa-crown text-amber-500"></i><span>Modo Maestro</span></div>
                </button>
              )}
              <button onClick={handleLogout} className="w-full text-left p-4 rounded-2xl hover:bg-rose-50 flex items-center gap-3 text-rose-600 font-bold border-t">
                <i className="fa-solid fa-right-from-bracket"></i><span>Cerrar Sesión</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
};

const rootElement = document.getElementById('root');
if (rootElement) {
  createRoot(rootElement).render(<App />);
}
