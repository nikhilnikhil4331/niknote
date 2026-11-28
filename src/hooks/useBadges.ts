import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

interface Badge {
  id: string;
  name: string;
  description: string;
  icon: string;
  category: string;
  requirement_type: string;
  requirement_value: number;
}

interface EarnedBadge extends Badge {
  earned_at: string;
}

export function useBadges() {
  const { user } = useAuth();
  const [allBadges, setAllBadges] = useState<Badge[]>([]);
  const [earnedBadges, setEarnedBadges] = useState<EarnedBadge[]>([]);
  const [loading, setLoading] = useState(true);
  /**
   * True when the badge catalogue could not be read. Without this the page
   * renders "0/0 badges earned", which is indistinguishable from a genuinely
   * empty account — a network failure looked like a feature.
   */
  const [error, setError] = useState<string | null>(null);

  const fetchBadges = useCallback(async () => {
    setError(null);
    // Fetch all badges
    const { data: badges, error: badgesError } = await supabase
      .from('badges')
      .select('*')
      .order('category', { ascending: true });

    if (badgesError) {
      setError(badgesError.message || 'Could not load the badge catalogue');
      setLoading(false);
      return;
    }
    if (badges) setAllBadges(badges);

    // Fetch earned badges
    if (user) {
      const { data: earned } = await supabase
        .from('user_badges')
        .select('*, badges(*)')
        .eq('user_id', user.id);

      if (earned) {
        setEarnedBadges(earned.map((e: any) => ({
          ...e.badges,
          earned_at: e.earned_at,
        })));
      }
    }

    setLoading(false);
  }, [user]);

  const earnBadge = useCallback(async (badgeId: string) => {
    if (!user) return false;

    // Check if already earned
    const alreadyEarned = earnedBadges.find(b => b.id === badgeId);
    if (alreadyEarned) return false;

    const { error } = await supabase
      .from('user_badges')
      .insert({ user_id: user.id, badge_id: badgeId });

    if (!error) {
      await fetchBadges();
      return true;
    }
    return false;
  }, [user, earnedBadges, fetchBadges]);

  const isBadgeEarned = useCallback((badgeId: string) => {
    return earnedBadges.some(b => b.id === badgeId);
  }, [earnedBadges]);

  useEffect(() => {
    fetchBadges();
  }, [fetchBadges]);

  return {
    allBadges,
    earnedBadges,
    loading,
    error,
    earnBadge,
    isBadgeEarned,
    earnedCount: earnedBadges.length,
    totalCount: allBadges.length,
  };
}
