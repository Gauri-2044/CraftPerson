import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../services/api.js';
import { useToast } from '../components/ToastProvider.jsx';
import FormField from '../components/FormField.jsx';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validate({ name, email, password, confirm }) {
  const errors = {};
  if (!name.trim()) errors.name = 'Enter your name.';
  if (!EMAIL_PATTERN.test(email)) errors.email = 'Enter a valid email address.';
  if (
    typeof password !== 'string' ||
    password.length < 8 ||
    Buffer.byteLength(password, 'utf8') > 72
  ) {
    throw new AuthServiceError(
      'Invalid password length',
      'VALIDATION_ERROR',
      400
    );
  }
  if (confirm !== password) errors.confirm = 'Passwords do not match.';
  return errors;
}

export default function RegisterPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  async function handleSubmit(e) {
    e.preventDefault();
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length) return;
    setSubmitting(true);
    try {
      await api.register({ name: form.name.trim(), email: form.email.trim(), password: form.password });
      setSuccess('created');
      showToast('Account created. Taking you to log in.');
      setTimeout(() => navigate('/login'), 1200);
    } catch (err) {
      showToast(err.message, { type: 'error' });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto max-w-md px-4 py-14">
      <h1 className="text-3xl text-forest">Create your account</h1>
      <form onSubmit={handleSubmit} noValidate className="card mt-6 space-y-4 p-6">
        <FormField label="Name" autoComplete="name" value={form.name} onChange={set('name')} error={errors.name} required />
        <FormField label="Email" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} required />
        <FormField label="Password" type="password" autoComplete="new-password" value={form.password} onChange={set('password')} error={errors.password} hint="At least 8 characters." required />
        <FormField label="Confirm password" type="password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} error={errors.confirm} required />
        <button className="btn-primary w-full" disabled={submitting || Boolean(success)}>{submitting ? 'Creating account…' : 'Create account'}</button>
      </form>
      <p className="mt-4 text-sm text-muted">Already registered? <Link to="/login" className="text-forest underline">Log in</Link></p>
    </main>
  );
}
