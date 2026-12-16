import React from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { cloud } = vi.hoisted(() => ({
  cloud: {
    user: { id: 'cloud-reader-1' },
    habits: [{
      id: 'cloud-habit-1', name: 'Cloud-only habit', emoji: '🌱', block: 'morning',
      days: [1, 2, 3, 4, 5], archived: false, created_at: '2026-11-01T00:00:00Z',
    }],
    checks: [{ habit_id: 'cloud-habit-1', day: '2026-11-27' }],
  },
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: cloud.user, isGuest: false, loading: false }),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      const result = Promise.resolve({
        data: table === 'habits' ? cloud.habits : table === 'habit_checks' ? cloud.checks : [],
        error: null,
      });
      const query = Object.assign(result, {
        select: () => query,
        eq: () => query,
        order: () => query,
        gte: () => query,
      });
      return query;
    },
  },
}));

import { RoutineProvider, useRoutine } from '@/components/habits/RoutineProvider';

function CloudHabitProbe() {
  const { activeHabits } = useRoutine();
  return <output data-testid="active-habits">{activeHabits.map((habit) => habit.name).join(', ')}</output>;
}

beforeEach(() => {
  localStorage.clear();
  cloud.user = { id: 'cloud-reader-1' };
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('signed-in habit cloud restore', () => {
  it('restores cloud habits on a first visit instead of treating the generated demo seed as saved user data', async () => {
    render(
      <RoutineProvider>
        <CloudHabitProbe />
      </RoutineProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('active-habits')).toHaveTextContent('Cloud-only habit');
    });
    expect(screen.getByTestId('active-habits')).not.toHaveTextContent('Water Intake');
  });
});
