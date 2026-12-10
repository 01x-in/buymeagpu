import { useEffect, useRef, useState } from "react";
import { authLinks, isEmail } from "~/lib/auth-links";
import { ChipIcon } from "./chip-icon";

type AuthDialogProps = {
  /** null: closed. "": plain log in or sign up. A handle: sign up to claim it. */
  claim: string | null;
  onClose: () => void;
};

/** Log in or sign up. Sign-in itself arrives in milestone 2; until then the buttons go to /start. */
export function AuthDialog({ claim, onClose }: AuthDialogProps): React.JSX.Element {
  const ref = useRef<HTMLDialogElement>(null);
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState<{ text: string; bad: boolean }>({ text: "", bad: false });
  const handle = claim ?? "";
  const links = authLinks(handle);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (claim !== null && !dialog.open) dialog.showModal();
    if (claim === null && dialog.open) dialog.close();
  }, [claim]);

  return (
    <dialog
      ref={ref}
      className="auth"
      id="auth"
      aria-labelledby="auth-h"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
    >
      <button className="x" type="button" aria-label="Close" onClick={() => ref.current?.close()}>×</button>
      {handle ? (
        <p className="claimed" aria-label={`buymeagpu.com/${handle}`}>
          <ChipIcon size={52} />
          <span>/</span>
          <b>{handle}</b>
        </p>
      ) : (
        <ChipIcon size={56} />
      )}
      <h2 id="auth-h">{handle ? "Sign up to claim it" : "Log in or sign up"}</h2>
      <p>One account for your GPU goal page.</p>
      <a className="pill lg gh" href={links.github} autoFocus>
        <svg width="20" height="20" viewBox="0 0 16 16" fill="#fff" aria-hidden="true">
          <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
        </svg>
        Continue with GitHub
      </a>
      <a className="pill lg gg" href={links.google}>
        <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
          <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
          <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
          <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
        </svg>
        Continue with Google
      </a>
      <p className="or">or</p>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!isEmail(email)) {
            setMsg({ text: "Write an email address with an @, like name@example.com.", bad: true });
            return;
          }
          setMsg({ text: `Email sign-in opens soon. We'll send the link to ${email.trim()} then.`, bad: false });
        }}
      >
        <label htmlFor="auth-email">Email</label>
        <input
          id="auth-email"
          type="email"
          autoComplete="email"
          inputMode="email"
          aria-describedby="email-msg"
          aria-invalid={msg.bad ? true : undefined}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <button className="pill lg" type="submit">Continue with email</button>
        <p className={msg.bad ? "msg bad" : "msg"} id="email-msg" role="status">{msg.text}</p>
      </form>
      <small>We'll email you a sign-in link. No password needed. Supporters don't need an account to chip in.</small>
    </dialog>
  );
}
