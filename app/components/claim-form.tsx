import { useState } from "react";
import { cleanHandle, validateHandle } from "~/lib/goal";

const MESSAGES = {
  empty: "Write the name you want after buymeagpu.com/, using letters, numbers, - or _.",
  "too-short": "Use at least 3 characters.",
  reserved: "That name is taken by the site. Try another.",
} as const;

type ClaimFormProps = {
  handle: string;
  onHandleChange: (handle: string) => void;
  /** Called with a valid handle: the page opens the sign-up dialog for it. */
  onClaim: (handle: string) => void;
};

/** The hero's buymeagpu.com/<handle> field. */
export function ClaimForm({ handle, onHandleChange, onClaim }: ClaimFormProps): React.JSX.Element {
  const [error, setError] = useState("");

  const onSubmit: React.ComponentProps<"form">["onSubmit"] = (e) => {
    e.preventDefault();
    const check = validateHandle(handle);
    if (!check.ok) {
      setError(MESSAGES[check.reason]);
      return;
    }
    setError("");
    onClaim(check.handle);
  };

  return (
    <>
      <form className="claim" id="claim" noValidate onSubmit={onSubmit}>
        <label htmlFor="handle">buymeagpu.com/</label>
        <input
          id="handle"
          name="handle"
          placeholder="yourname"
          autoComplete="username"
          spellCheck={false}
          maxLength={30}
          aria-describedby="handle-err"
          aria-invalid={error ? true : undefined}
          value={handle}
          onChange={(e) => {
            onHandleChange(cleanHandle(e.target.value));
            setError("");
          }}
        />
        <button className="pill lg" type="submit">Start my GPU goal</button>
      </form>
      <p className="err" id="handle-err" role="status">{error}</p>
    </>
  );
}
