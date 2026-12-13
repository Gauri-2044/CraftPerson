import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import FormField from '../components/FormField.jsx';

export default function LoginPage() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  async function handleSubmit(e) {
    e.preventDefault();
    const found = {};
    if (!form.email.trim()) found.email = 'Enter your email.';
    if (!form.password) found.password = 'Enter your password.';
    setErrors(found);
    if (Object.keys(found).length) return;
    setSubmitting(true);
    try {
      await login(form.email.trim(), form.password);
      showToast('You’re signed in.');
      navigate(location.state?.from ?? '/', { replace: true });
    } catch (err) {
      showToast(err.message, { type: 'error' });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto max-w-md px-4 py-14">
      <h1 className="text-3xl text-forest">Welcome back</h1>
      <form onSubmit={handleSubmit} noValidate className="card mt-6 space-y-4 p-6">
        <FormField label="Email" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} required />
        <FormField label="Password" type="password" autoComplete="current-password" value={form.password} onChange={set('password')} error={errors.password} required />
        <button className="btn-primary w-full" disabled={submitting}>{submitting ? 'Logging in…' : 'Log in'}</button>
      </form>
      <p className="mt-4 text-sm text-muted">New here? <Link to="/register" className="text-forest underline">Create an account</Link></p>
    </main>
  );
}
