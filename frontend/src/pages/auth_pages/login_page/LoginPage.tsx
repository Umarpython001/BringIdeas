import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { signInUser } from '../../../services/authService';
import { notify } from '../../../notifications/notify';
import '../auth.css';
import { friendlySignInError } from '../../../notifications/authErrors';

type Values = { email: string; password: string };

type Errors = Partial<Record<keyof Values, string>>;

// Log in: same mural split as signup, shorter sheet.
function LoginPage() {

  const [values, setValues] = useState<Values>({ email: '', password: '' });

  const [errors, setErrors] = useState<Errors>({});

  const [submitting, setSubmitting] = useState(false);

  const navigate = useNavigate();

  const location = useLocation();

  const update =
    (field: keyof Values) =>
    (event: ChangeEvent<HTMLInputElement>) =>
      setValues((current) => ({ ...current, [field]: event.target.value }));

  function validate(): Errors {

    const next: Errors = {};

    if (!values.email.trim()) next.email = 'Email is required.';

    else if (!/^\S+@\S+\.\S+$/.test(values.email.trim())) next.email = "That email doesn't look right.";

    if (!values.password) next.password = 'Password is required.';

    return next;
  }


  async function handleSubmit(event: FormEvent<HTMLFormElement>) {

    event.preventDefault();

    const next = validate();

    setErrors(next);

    // Put the visitor on the first field that needs attention.
    if (next.email || next.password) {

      document.getElementById(next.email ? 'li-email' : 'li-password')?.focus();

      return;
    }

    setSubmitting(true);

    try {

      await signInUser(values.email, values.password);

      notify.dismiss('login-error');

      // SessionContext hears about the login by itself, so there's nothing to
      // save here. Go back to the page they wanted (RequireSession passes it
      // along as state.from), or to the feed.
      navigate(location.state?.from ?? '/home', { replace: true });

    } catch (error) {

      const friendly = friendlySignInError(error);


      if (friendly.field) {
        setErrors((current) => ({ ...current, [friendly.field as keyof Values]: friendly.title }));
      }

      notify.error({
        id: 'login-error',
        title: friendly.title,
        message: friendly.message,
        action:
          friendly.field === 'email' && friendly.title.includes('already')
            ? { label: 'Check credentials and try again', to: '/login' }
            : undefined,
      });
      

      setSubmitting(false);
    }
  }

  const renderError = (field: keyof Values) =>
    errors[field] ? (
      <p className="au-err" id={`li-${field}-err`}>
        <span className="au-err-dot" aria-hidden="true" />
        {errors[field]}
      </p>
    ) : undefined;

  const state = (field: keyof Values) => ({
    'aria-invalid': errors[field] ? true : undefined,
    'aria-describedby': errors[field] ? `li-${field}-err` : undefined,
    className: errors[field] ? 'au-field au-bad' : 'au-field',
  });

  return (
    <div className="au-auth">
      <section className="au-mural" aria-label="BringIdeas">
        <h1 className="au-title">
          Sign
          <br />
          in<span className="au-dot">.</span>
        </h1>
        <hr className="au-rule" />
        <p className="au-sub">
          Back already? Good. Your name is still on the sheet — pick things up
          right where you left them.
        </p>
        <div className="au-chips" aria-hidden="true">
          <span className="au-chip">Ideas</span>
          <span className="au-chip">Votes</span>
          <span className="au-chip">Discovery</span>
        </div>
        <div className="au-blob au-blob-teal" aria-hidden="true" />
      </section>

      <div className="au-side">
        <form
          className="au-sheet"
          aria-label="Log in"
          noValidate
          aria-busy={submitting}
          onSubmit={handleSubmit}
        >
          <div className="au-group">
            <label className="au-label" htmlFor="li-email">
              Email
            </label>

            <input
              id="li-email"
              name="email"
              type="email"
              autoComplete="username"
              required
              value={values.email}
              onChange={update('email')}
              {...state('email')}
            />

            {renderError('email')}
          </div>

          <div className="au-group">
            <label className="au-label" htmlFor="li-password">
              Password
            </label>

            <input
              id="li-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={values.password}
              onChange={update('password')}
              {...state('password')}
            />

            {renderError('password')}
          </div>

          <button className="au-cta" disabled={submitting}>
            {submitting ? 'Checking the sheet…' : 'Sign in'}
          </button>

          <p className="au-alt">
            First time here? <Link to="/signup">Sign up</Link>
          </p>
        </form>
      </div>
    </div>
  );
}

export default LoginPage;
