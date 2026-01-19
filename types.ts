
export interface User {
  id: string;
  email: string;
  name: string;
  createdAt: number;
  role?: 'user' | 'master';
}

export interface UserProfile extends InterviewData {
  adultAvailability: 'low' | 'medium' | 'high';
  adultExperience: 'beginner' | 'intermediate';
  adultEmotionalState: string;
  onboarded: boolean;
  userId: string;
}

export interface InterviewData {
  childName: string;
  age: string;
  sex: string;
  attendsSchool: boolean;
  schoolSchedule?: string;
  hasYoungerSiblings: boolean;
  siblingsAges?: string;
  previousTherapies: string[];
  motorMilestones: {
    crawledAt?: string;
    walkedAt?: string;
    toesWalking: boolean;
    runsAndJumps: boolean;
  };
  language: {
    wordCount: string;
    sentenceFormation: boolean;
    phoneticDifficulties: string[]; // e.g., 'S', 'R', 'Z'
    intelligibility: 'clear' | 'partial' | 'low';
  };
  behavior: {
    tantrums: 'rare' | 'frequent' | 'extreme';
    regressions: boolean;
    frustrationTolerance: 'low' | 'medium' | 'high';
    socialPreference: 'solo' | 'shared';
  };
  habits: {
    sugarConsumption: 'none' | 'moderate' | 'high';
    screenTimeHours: string;
    nightScreens: boolean;
  };
}

export interface PrioritizedArea {
  area: string;
  status: 'fortalecer' | 'estimular' | 'acompañar';
  description: string;
}

export interface Activity {
  title: string;
  description: string;
  duration: string;
  type: 'conductual' | 'ocupacional' | 'lenguaje' | 'motricidad' | 'hábitos';
  imageUrl?: string;
  reminderTime?: string; // Formato HH:mm
  completed?: boolean;
}

export interface WeeklyPlan {
  prioritizedAreas: PrioritizedArea[];
  schedule: {
    day: string;
    activities: Activity[];
  }[];
  advice: string;
}

export interface CoachTip {
  scenario: string;
  whatToSay: string;
  whatToAvoid: string;
  reasoning: string;
}

export type View = 'dashboard' | 'plan' | 'coach' | 'edu' | 'tracking' | 'support' | 'profile' | 'admin';
export type AuthView = 'login' | 'register' | 'forgot-password';
