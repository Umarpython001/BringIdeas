import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate } from 'react-router';
import { isAxiosError } from 'axios';
import {
  createIdea,
  IDEA_TAGS,
  IMAGE_MAX_BYTES,
  IMAGE_TYPES,
  removeIdeaImage,
  uploadIdeaImage,
  type IdeaTag,
} from '../../services/ideasService';
import { notify } from '../../notifications/notify';
import { clearDraft, readDraft, saveDraft } from '../../session/ideaDraft';
import { useSession } from '../../session/SessionContext';
import { HandMark } from '../home_page/marks';
import '../auth_pages/auth.css';
import '../home_page/feed.css';
import './newIdea.css';

// The minimums match backend/app/models/idea.py. The title maximum is the
// PRD's 120 (§7.1), which is stricter than the backend's 255.
const TITLE_MIN = 10;

const TITLE_MAX = 120;

const BODY_MIN = 20;

const BODY_MAX = 2000;

type Field = 'title' | 'body' | 'image';

type Errors = Partial<Record<Field, string>>;

type Picture = { file: File; url: string };

// Counts characters the way Python and Postgres do, so an emoji is 1, not 2.
const lengthOf = (text: string) => [...text.trim()].length;

function checkTitle(title: string) {

  const length = lengthOf(title);

  if (length === 0) return 'Give your idea a title.';

  if (length < TITLE_MIN) return `Make the title at least ${TITLE_MIN} characters.`;

  if (length > TITLE_MAX) return `Cut the title down to ${TITLE_MAX} characters.`;
}

function checkBody(body: string) {

  const length = lengthOf(body);

  if (length === 0) return 'Describe your idea.';

  if (length < BODY_MIN) return `Say a bit more: at least ${BODY_MIN} characters.`;

  if (length > BODY_MAX) return `Cut the description down to ${BODY_MAX.toLocaleString()} characters.`;
}

function checkImage(file: File) {

  if (!IMAGE_TYPES.includes(file.type)) return "That file won't work here. Use a JPG, PNG or WebP.";

  if (file.size > IMAGE_MAX_BYTES) return 'That picture is over 5 MB. Pick a smaller one.';
}

// Post an idea: a plain form on one side, and on the other the poster it
// will become, filling in as you type.
export default function NewIdeaPage() {

  const { status, user } = useSession();

  const navigate = useNavigate();

  // Text they'd already typed before a reload or a lost session, if any.
  const [draft] = useState(() => readDraft(user?.id));

  const [title, setTitle] = useState(draft?.title ?? '');

  const [body, setBody] = useState(draft?.body ?? '');

  const [tags, setTags] = useState<IdeaTag[]>(draft?.tags ?? []);

  const [picture, setPicture] = useState<Picture | null>(null);

  const [errors, setErrors] = useState<Errors>({});

  const [dragging, setDragging] = useState(false);

  const [submitting, setSubmitting] = useState(false);

  // State only updates on the next redraw; the ref stops a fast double-click.
  const inFlight = useRef(false);

  const fileInput = useRef<HTMLInputElement | null>(null);

  const submitButton = useRef<HTMLButtonElement | null>(null);

  // Free the picture's preview URL when it's replaced or the page closes.
  const pictureUrl = picture?.url;

  useEffect(() => {

    if (!pictureUrl) return;

    return () => URL.revokeObjectURL(pictureUrl);
  }, [pictureUrl]);

  // Save the text as they type.
  const userId = user?.id;

  useEffect(() => {

    if (!userId) return;

    if (title || body || tags.length > 0) saveDraft({ userId, title, body, tags });

    else clearDraft();

  }, [userId, title, body, tags]);

  const setError = (field: Field, message?: string) =>
    setErrors((current) => ({ ...current, [field]: message }));

  function pickPicture(file: File | undefined) {

    if (!file || inFlight.current) return;

    const problem = checkImage(file);

    setError('image', problem);

    // A bad pick never throws away the good picture that's already there.
    if (!problem) setPicture({ file, url: URL.createObjectURL(file) });
  }

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {

    pickPicture(event.target.files?.[0]);

    event.target.value = ''; // so picking the same file again still counts
  }

  function onDrop(event: DragEvent) {

    event.preventDefault();

    setDragging(false);

    pickPicture(event.dataTransfer.files[0]);
  }

  function removePicture() {

    setPicture(null);

    setError('image');

    fileInput.current?.focus();
  }

  function toggleTag(tag: IdeaTag) {

    setTags((current) => (current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag]));
  }

  async function handleSubmit(event: FormEvent) {

    event.preventDefault();

    if (inFlight.current || !user) return;

    const next: Errors = { title: checkTitle(title), body: checkBody(body) };

    setErrors(next);

    if (next.title || next.body) {
      document.getElementById(next.title ? 'ni-title' : 'ni-body')?.focus();

      return;
    }

    inFlight.current = true;

    setSubmitting(true);

    // Turns the form back on and puts focus somewhere useful. flushSync redraws
    // right away, because a field that's still disabled can't take focus.
    const stop = (focusOn: HTMLElement | null) => {

      inFlight.current = false;

      flushSync(() => setSubmitting(false));

      focusOn?.focus();
    };

    // 1. The picture goes up first, because the idea needs its path.
    let imagePath: string | undefined;

    if (picture) {
      try {
        imagePath = await uploadIdeaImage(picture.file, user.id);
      } catch (error) {
        console.error('Could not upload the picture:', error);

        setError('image', "Your picture didn't upload. Try again, or remove it and post without it.");

        stop(fileInput.current);

        return;
      }
    }

    // 2. Then the idea.
    try {
      await createIdea({
        title: title.trim(),
        body: body.trim(),
        tags,
        ...(imagePath && { image_path: imagePath }),
      });
    } catch (error) {
      console.error('Could not post the idea:', error);

      const code = isAxiosError(error) ? error.response?.status : undefined;

      // Only delete the picture if the server clearly said no. After a timeout
      // the idea may have been saved, and it would lose its picture.
      if (imagePath && code && code < 500) void removeIdeaImage(imagePath);

      notify.error({
        id: 'post-idea',
        title: "Your idea didn't post.",
        message:
          code === 401
            ? 'Sign in again, then post it. Your text is saved.'
            : code === 422 && imagePath
              ? "Ideas with pictures can't be saved right now. Remove the picture and post again."
              : code
                ? 'Your text is still here. Try again in a moment.'
                : "We couldn't confirm it went through. Check the wall before you try again.",
      });

      stop(submitButton.current);

      return;
    }

    clearDraft();

    notify.success({ id: 'post-idea', title: 'Your idea is on the wall.' });

    navigate('/home');
  }

  // Signed up but not confirmed: there's no token yet, so posting would fail.
  if (status === 'pending') {
    return (
      <div className="fd">
        <div className="fd-failed">
          <h1 className="fd-empty-title">Confirm your email to post.</h1>

          <p className="fd-empty-body">Open the link we sent to {user?.email}, then come back and hang your idea.</p>
        </div>
      </div>
    );
  }

  const titleLength = lengthOf(title);

  const bodyLength = lengthOf(body);

  const renderError = (field: Field) =>
    errors[field] && (
      <p className="au-err" id={`ni-${field}-err`} role={field === 'image' ? 'alert' : undefined}>
        <span className="au-err-dot" aria-hidden="true" />

        {errors[field]}
      </p>
    );

  const describe = (field: Field) => ({
    'aria-invalid': errors[field] ? true : undefined,
    'aria-describedby': `ni-${field}-hint${errors[field] ? ` ni-${field}-err` : ''}`,
  });

  return (
    <div className="ni">
      <div className="ni-side">
        <form className="ni-form" aria-labelledby="ni-heading" noValidate aria-busy={submitting} onSubmit={handleSubmit}>
          <h1 className="fd-title" id="ni-heading">
            Post an idea
          </h1>

          <fieldset className="ni-fields" disabled={submitting}>
            <div className="ni-group">
              <div className="ni-label-row">
                <label className="au-label" htmlFor="ni-title">
                  Title
                </label>

                <span className={`ni-count${titleLength > TITLE_MAX ? ' is-over' : ''}`} id="ni-title-hint">
                  {titleLength} / {TITLE_MAX}
                </span>
              </div>

              <input
                id="ni-title"
                name="title"
                autoComplete="off"
                required
                value={title}
                onChange={(event) => {

                  setTitle(event.target.value);

                  if (errors.title) setError('title', checkTitle(event.target.value));
                }}
                className={`au-field${errors.title ? ' au-bad' : ''}`}
                {...describe('title')}
              />

              {renderError('title')}
            </div>

            <div className="ni-group">
              <div className="ni-label-row">
                <label className="au-label" htmlFor="ni-body">
                  The idea
                </label>

                <span className={`ni-count${bodyLength > BODY_MAX ? ' is-over' : ''}`}>
                  {bodyLength.toLocaleString()} / {BODY_MAX.toLocaleString()}
                </span>
              </div>

              <p className="ni-hint" id="ni-body-hint">
                What's the problem, what would you do about it, and who does it help?
              </p>

              <textarea
                id="ni-body"
                name="body"
                rows={7}
                required
                value={body}
                onChange={(event) => {

                  setBody(event.target.value);

                  if (errors.body) setError('body', checkBody(event.target.value));
                }}
                className={`au-field ni-textarea${errors.body ? ' au-bad' : ''}`}
                {...describe('body')}
              />

              {renderError('body')}
            </div>

            <div className="ni-group">
              <p className="au-label" id="ni-image-label">
                Picture <span className="au-opt">(optional)</span>
              </p>

              <p className="ni-hint" id="ni-image-hint">
                A sketch, a screenshot or a photo that backs up your idea. JPG, PNG or WebP, up to 5 MB.
              </p>

              <div
                className={`ni-drop${dragging ? ' is-over' : ''}${picture ? ' has-picture' : ''}${errors.image ? ' is-bad' : ''}`}
                onDragOver={(event) => {

                  event.preventDefault();

                  setDragging(true);
                }}
                onDragLeave={(event) => {

                  if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false);
                }}
                onDrop={onDrop}
              >
                <input
                  ref={fileInput}
                  id="ni-image"
                  type="file"
                  accept={IMAGE_TYPES.join(',')}
                  className="ni-file"
                  aria-labelledby="ni-image-label ni-image-action"
                  onChange={onFileChange}
                  {...describe('image')}
                />

                {picture && (
                  <>
                    <img className="ni-thumb" src={picture.url} alt="" />

                    <span className="ni-filename">{picture.file.name}</span>
                  </>
                )}

                <label className="ni-pick" htmlFor="ni-image" id="ni-image-action">
                  {picture ? 'Change' : 'Choose a picture'}
                </label>

                {picture ? (
                  <button type="button" className="ni-remove" onClick={removePicture}>
                    Remove
                  </button>
                ) : (
                  <span className="ni-drop-note">or drop one here</span>
                )}
              </div>

              {renderError('image')}
            </div>

            <fieldset className="ni-group ni-tags">
              <legend className="au-label">
                Tags <span className="au-opt">(optional)</span>
              </legend>

              <p className="ni-hint">Pick any that fit. The poster shows the first three you pick.</p>

              <div className="ni-tag-list">
                {IDEA_TAGS.map((tag) => (
                  <label key={tag} className="ni-tag">
                    <input type="checkbox" checked={tags.includes(tag)} onChange={() => toggleTag(tag)} />

                    <span>{tag}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <button ref={submitButton} className="au-cta" type="submit">
              {submitting ? 'Hanging it up…' : 'Hang it on the wall'}
            </button>
          </fieldset>
        </form>
      </div>

      {/* Repeats what's in the form, so screen readers skip it. */}
      <div className="ni-mural" aria-hidden="true">
        <div className="ni-hang">
          <article className="fd-poster fd-fill-sheet ni-poster">
            <div className="fd-stamps">
              <span className="fd-made">
                <HandMark />
                Hand-made
              </span>
            </div>

            <p className={`fd-idea${title.trim() ? '' : ' ni-blank'}`}>{title.trim() || 'Your title goes here'}</p>

            {picture && (
              <img
                className="ni-poster-image"
                src={picture.url}
                alt=""
                onError={() => {

                  setPicture(null);

                  setError('image', "We couldn't open that picture. Try a different one.");
                }}
              />
            )}

            <p className={`fd-body${body.trim() ? '' : ' ni-blank'}`}>
              {body.trim() || 'Your idea shows up here as you type.'}
            </p>

            <div className="fd-foot">
              <p className="fd-meta">
                <span className="fd-by">@{user?.username}</span>

                <span>just now</span>
              </p>

              {tags.length > 0 && <p className="fd-tags">{tags.slice(0, 3).join(', ')}</p>}
            </div>
          </article>
        </div>

        <div className="au-blob ni-blob" />
      </div>
    </div>
  );
}
