import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Shield, Lock, User, Eye, EyeOff, AlertCircle, Loader2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { supabase, SUPABASE_URL } from '@/integrations/supabase/client';
import { diagnoseTransport, functionsEndpoint } from '@/lib/adminLoginDiagnostics';

export default function AdminLogin() {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  // Check if already authenticated
  useEffect(() => {
    const adminToken = sessionStorage.getItem('admin_token');
    const expiresAt = sessionStorage.getItem('admin_expires');
    
    if (adminToken && expiresAt && Date.now() < parseInt(expiresAt)) {
      navigate('/admin-panel-nikhil');
    }
  }, [navigate]);

  /** Stores the session and moves on. Shared by the direct and proxied paths. */
  const grantAccess = (token: string, expiresAt: number | string) => {
    sessionStorage.setItem('admin_token', token);
    sessionStorage.setItem('admin_expires', String(expiresAt));
    toast.success('Admin access granted');
    navigate('/admin-panel-nikhil');
  };

  /**
   * Repeats the sign-in from our own server.
   *
   * Used only when the direct edge call produced no HTTP response at all. The
   * route forwards the same credentials to the same function, so the outcome is
   * identical — the difference is that there is no browser policy in the way.
   * A real rejection (401, 429) comes back here as `ok: false` **with** a
   * message, and that message is shown as-is rather than being replaced by a
   * network error.
   */
  const signInThroughProxy = async (
    user: string,
    pass: string,
  ): Promise<{ ok: boolean; data?: { success?: boolean; token?: string; expiresAt?: number }; message?: string }> => {
    try {
      const res = await fetch('/api/admin-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: user, password: pass }),
      });
      const body = (await res.json().catch(() => null)) as
        | { success?: boolean; token?: string; expiresAt?: number; error?: string; message?: string }
        | null;

      if (res.ok && body?.success && body?.token) {
        return { ok: true, data: { success: true, token: body.token, expiresAt: body.expiresAt } };
      }

      // The function's own wording is better than anything we could invent:
      // it already distinguishes a lockout from a wrong password.
      const message =
        body?.message ||
        body?.error ||
        (res.status === 401
          ? 'Invalid admin credentials'
          : res.status === 429
            ? 'Too many attempts. Try again later.'
            : res.status === 502
              ? 'The admin service is unreachable from the server. That is a deployment problem, not a password problem.'
              : `The admin service answered HTTP ${res.status}.`);
      return { ok: false, message };
    } catch (err) {
      // /api/admin-login itself failed: the deployment has no such route, or the
      // visitor is offline. Nothing more to try.
      console.error('[admin-login] proxy fallback failed', err);
      return { ok: false };
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const { data, error: fnError } = await supabase.functions.invoke('admin-auth', {
        body: { username, password }
      });

      if (fnError || !data?.success || !data?.token) {
        // Same reasoning as the AdminPanelNikhil gate: the old single
        // "Invalid credentials" made a 500, a 429 lockout, a CORS rejection
        // and a genuine wrong password look identical. The one case where the
        // admin should retype something is 401, so say that only then.
        const status = (fnError as { context?: { status?: number } } | null)?.context?.status;

        // No HTTP status at all means the request never got an answer. The SDK
        // flattens every one of those into "Failed to send a request", so pull
        // the browser's real error out and log the endpoint that was tried.
        // Without this an admin cannot tell a blocked origin from a dead
        // network, and both look like a wrong password.
        if (fnError && status === undefined) {
          const diagnosis = diagnoseTransport(
            fnError,
            functionsEndpoint('admin-auth', SUPABASE_URL),
          );
          console.error('[admin-login] edge call failed before any response', diagnosis.raw);

          // The direct path died before any response — a stale build URL, a
          // rejected origin or a preflight the allowlist does not list. All of
          // those are our faults, and none of them should be able to lock the
          // admin out of the one panel that can fix the site. Repeat the same
          // call from the server, where none of those policies apply.
          const proxied = await signInThroughProxy(username, password);
          if (proxied.ok && proxied.data?.success && proxied.data?.token) {
            grantAccess(proxied.data.token, proxied.data.expiresAt);
            return;
          }

          const msg = proxied.message || `Could not reach the admin service. ${diagnosis.cause} — ${diagnosis.advice} (Endpoint: ${diagnosis.endpoint})`;
          setError(msg);
          toast.error('Could not reach the admin service. See the error under the form.');
          return;
        }

        const msg =
          data?.error ||
          (status === 500
            ? 'Server error in the admin service — check the function logs.'
            : status === 429
              ? 'Too many attempts. Try again later.'
              : status === 401
                ? 'Invalid admin credentials'
                : fnError
                  ? `Could not reach the admin service (${fnError.message}).`
                  : 'Invalid admin credentials');
        setError(msg);
        toast.error(msg);
        return;
      }

      grantAccess(data.token, data.expiresAt);
    } catch (err) {
      console.error('Admin login error:', err);
      setError('Server error. Please try again.');
      toast.error('Authentication failed');
    } finally {
      setIsLoading(false);
    }
  };


  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center p-4">
      {/* Background pattern */}
      <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxnIGZpbGw9IiNmZmYiIGZpbGwtb3BhY2l0eT0iMC4wMyI+PGNpcmNsZSBjeD0iMzAiIGN5PSIzMCIgcj0iMSIvPjwvZz48L2c+PC9zdmc+')] opacity-50" />
      
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 300, damping: 30 }}
        className="relative w-full max-w-md"
      >
        {/* Card */}
        <div className="bg-slate-800/50 backdrop-blur-2xl border border-slate-700/50 rounded-3xl p-8 shadow-2xl">
          {/* Header */}
          <div className="text-center mb-8">
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.1, type: 'spring', stiffness: 400 }}
              className="w-20 h-20 rounded-2xl bg-gradient-to-br from-red-500 to-orange-500 flex items-center justify-center mx-auto mb-4 shadow-lg shadow-red-500/25"
            >
              <Shield className="w-10 h-10 text-white" />
            </motion.div>
            <h1 className="text-2xl font-bold text-white mb-2">Admin Access</h1>
            <p className="text-slate-400 text-sm">Restricted area. Authorized personnel only.</p>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-center gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm"
              >
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                {error}
              </motion.div>
            )}

            <div className="space-y-2">
              <Label htmlFor="username" className="text-slate-300 text-sm font-medium">
                Username
              </Label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
                <Input
                  id="username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin"
                  className="pl-11 h-12 bg-slate-900/50 border-slate-700 text-white placeholder:text-slate-500 rounded-xl focus:border-red-500 focus:ring-red-500/20"
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="password" className="text-slate-300 text-sm font-medium">
                Password
              </Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter admin password"
                  className="pl-11 pr-11 h-12 bg-slate-900/50 border-slate-700 text-white placeholder:text-slate-500 rounded-xl focus:border-red-500 focus:ring-red-500/20"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              disabled={isLoading}
              className="w-full h-12 rounded-xl bg-gradient-to-r from-red-500 to-orange-500 hover:from-red-600 hover:to-orange-600 text-white font-semibold shadow-lg shadow-red-500/25 transition-all duration-200"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin mr-2" />
                  Authenticating...
                </>
              ) : (
                <>
                  <Lock className="w-5 h-5 mr-2" />
                  Access Admin Panel
                </>
              )}
            </Button>
          </form>

          {/* Footer */}
          <div className="mt-6 pt-6 border-t border-slate-700/50 text-center">
            <p className="text-slate-500 text-xs">
              This area is monitored. Unauthorized access attempts will be logged.
            </p>
          </div>
        </div>

        {/* Security badge */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3 }}
          className="mt-4 flex items-center justify-center gap-2 text-slate-500 text-sm"
        >
          <Shield className="w-4 h-4" />
          <span>Secured Connection</span>
        </motion.div>
      </motion.div>
    </div>
  );
}
