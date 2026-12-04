import { ComponentType, ReactNode } from 'react';
import { Sun, Sparkles, Moon, Home, BookOpen, Plus, User, ChevronLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { motion, useReducedMotion } from 'framer-motion';
import { haptic } from '@/hooks/useHaptics';
import { useMobileAppearance } from './useMobileAppearance';
import { canGoBack } from './MobileBack';

export function IconButton({ icon: Icon, label, onClick, className = '', disabled = false }: { icon: ComponentType<{ className?: string }>; label: string; onClick: () => void; className?: string; disabled?: boolean }) {
  return <Button variant="ghost" size="icon" aria-label={label} title={label} onClick={onClick} disabled={disabled} className={cn('nn-icon', className)}><Icon className="h-5 w-5" /></Button>;
}
export function MobileHeader({ title, children, onBack }: { title: string; children?: ReactNode; onBack?: () => void }) {
  const navigate = useNavigate();
  // The arrow used to always navigate('/home'), which meant a reader who
  // opened Notes from the wheel and pressed back landed on the home screen
  // instead of where they came from. Pop the history when there is one, and
  // fall back to home only on a cold open (a shared link, or the installed app
  // starting fresh), where popping would leave the app entirely.
  const goBack = () => {
    if (onBack) { onBack(); return; }
    if (canGoBack()) navigate(-1);
    else navigate('/home');
  };
  return <header className="nn-header"><IconButton icon={ChevronLeft} label="Back" onClick={goBack} /><h1>{title}</h1><div className="flex items-center">{children || <span className="w-11" />}</div></header>;
}
export function ThemeSelector({ theme, onChange }: { theme: string; onChange: (value: 'light' | 'dark') => void }) {
  return <div className="nn-themes" aria-label="Appearance mode">{[{ id: 'light' as const, name: 'Light', icon: Sun }, { id: 'dark' as const, name: 'Dark', icon: Moon }].map(({ id, name, icon: Icon }) => <Button variant="ghost" key={id} className={cn('nn-theme', theme === id && 'nn-selected')} onClick={() => onChange(id)} aria-pressed={theme === id}><Icon className="h-5 w-5" /><span>{name}</span></Button>)}</div>;
}
export function MobileNavigation({ active }: { active: string }) {
  const navigate = useNavigate();
  const reducedMotion = useReducedMotion();
  const { appearance } = useMobileAppearance();
  const items = [{ id: 'home', label: 'Home', icon: Home, path: '/home' }, { id: 'notes', label: 'Notes', icon: BookOpen, path: '/notebooks' }, { id: 'create', label: 'Create note', icon: Plus, path: '/editor/new' }, { id: 'ai', label: 'NikAI', icon: Sparkles, path: '/ai' }, { id: 'profile', label: 'Profile', icon: User, path: '/account' }];
  const index = items.findIndex(item => item.id === active);
  const noMotion = reducedMotion || !appearance.animations;
  return <nav className="nn-navigation nn-navigation-swift" aria-label="Main navigation"><div className="nn-nav-track" aria-hidden="true"><motion.div className="nn-nav-highlight" initial={false} animate={{ x: `${Math.max(0, index) * 100}%`, opacity: index < 0 ? 0 : 1 }} transition={noMotion ? { duration: 0 } : { type: 'spring', stiffness: 440, damping: 34, mass: .7 }} /></div>{items.map(({ id, label, icon: Icon, path }) => <Button variant="ghost" key={id} aria-label={label} title={label} aria-current={active === id ? 'page' : undefined} className={cn('nn-nav-item', active === id && 'nn-active', id === 'create' && 'nn-create')} onClick={() => { if (active === id) return; haptic('selection'); navigate(path); }}><motion.span className="nn-nav-icon" animate={{ y: active === id ? -2 : 0, scale: active === id ? 1.08 : 1 }} transition={noMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 25 }}><Icon className="h-5 w-5" /></motion.span>{id !== 'create' && <span>{label}</span>}</Button>)}</nav>;
}