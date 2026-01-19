
import { UserProfile, WeeklyPlan } from "../types";
import { supabase } from "../lib/supabase";

const STORAGE_KEYS = {
  PROFILE: (id: string) => `vf_profile_${id}`,
  PLAN: (id: string) => `vf_plan_${id}`
};

export const databaseService = {
  saveProfile: async (userId: string, profile: UserProfile) => {
    if (supabase) {
      const { error } = await supabase
        .from('profiles')
        .upsert({
          id: userId,
          child_name: profile.childName,
          age: profile.age,
          onboarded: profile.onboarded,
          profile_data: profile
        });
      if (error) console.error("Error saving profile:", error);
    } else {
      localStorage.setItem(STORAGE_KEYS.PROFILE(userId), JSON.stringify(profile));
    }
  },

  getProfile: async (userId: string): Promise<UserProfile | null> => {
    if (supabase) {
      const { data, error } = await supabase
        .from('profiles')
        .select('profile_data')
        .eq('id', userId)
        .single();
      if (error || !data) return null;
      return data.profile_data as UserProfile;
    } else {
      const stored = localStorage.getItem(STORAGE_KEYS.PROFILE(userId));
      return stored ? JSON.parse(stored) : null;
    }
  },

  savePlan: async (userId: string, plan: WeeklyPlan) => {
    if (supabase) {
      const { error } = await supabase
        .from('plans')
        .upsert({
          user_id: userId,
          plan_data: plan
        });
      if (error) console.error("Error saving plan:", error);
    } else {
      localStorage.setItem(STORAGE_KEYS.PLAN(userId), JSON.stringify(plan));
    }
  },

  getPlan: async (userId: string): Promise<WeeklyPlan | null> => {
    if (supabase) {
      const { data, error } = await supabase
        .from('plans')
        .select('plan_data')
        .eq('user_id', userId)
        .single();
      if (error || !data) return null;
      return data.plan_data as WeeklyPlan;
    } else {
      const stored = localStorage.getItem(STORAGE_KEYS.PLAN(userId));
      return stored ? JSON.parse(stored) : null;
    }
  },

  clearUserData: async (userId: string) => {
    if (supabase) {
      await supabase.from('profiles').delete().eq('id', userId);
    } else {
      localStorage.removeItem(STORAGE_KEYS.PROFILE(userId));
      localStorage.removeItem(STORAGE_KEYS.PLAN(userId));
    }
  }
};
