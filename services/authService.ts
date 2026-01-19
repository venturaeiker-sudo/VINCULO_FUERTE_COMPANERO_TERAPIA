
import { User } from "../types";
import { supabase } from "../lib/supabase";

const LOCAL_USER_KEY = 'vinculo_fuerte_user';

export const authService = {
  register: async (email: string, pass: string, name: string): Promise<User> => {
    if (supabase) {
      const { data, error } = await supabase.auth.signUp({
        email,
        password: pass,
        options: { data: { full_name: name } }
      });
      if (error) throw error;
      if (!data.user) throw new Error("Error al crear usuario");
      return {
        id: data.user.id,
        email: data.user.email!,
        name: data.user.user_metadata.full_name || name,
        createdAt: new Date(data.user.created_at).getTime()
      };
    } else {
      // Local Fallback
      const mockUser: User = {
        id: 'local-' + Math.random().toString(36).substr(2, 9),
        email,
        name,
        createdAt: Date.now()
      };
      localStorage.setItem(LOCAL_USER_KEY, JSON.stringify(mockUser));
      return mockUser;
    }
  },

  login: async (email: string, pass: string): Promise<User> => {
    if (supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password: pass
      });
      if (error) throw error;
      if (!data.user) throw new Error("Credenciales inválidas");
      return {
        id: data.user.id,
        email: data.user.email!,
        name: data.user.user_metadata.full_name || 'Usuario',
        createdAt: new Date(data.user.created_at).getTime()
      };
    } else {
      // Local Fallback
      const stored = localStorage.getItem(LOCAL_USER_KEY);
      if (stored) {
        const user = JSON.parse(stored);
        if (user.email === email) return user;
      }
      throw new Error("Credenciales locales no encontradas. Regístrate primero.");
    }
  },

  logout: async () => {
    if (supabase) {
      await supabase.auth.signOut();
    } else {
      localStorage.removeItem(LOCAL_USER_KEY);
    }
  },

  getCurrentUser: (): User | null => {
    const stored = localStorage.getItem(LOCAL_USER_KEY);
    return stored ? JSON.parse(stored) : null;
  }
};
