import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { categories, type Item } from "./model";
export type Form = "login" | "register" | "verify" | "inbox" | "edit" | "add";
const titles = {
  login: "Sign in",
  register: "Create student account",
  verify: "Verify your email",
  inbox: "Check your inbox",
  edit: "Edit dish",
  add: "Add dish",
};
export function Forms({
  mode,
  edit,
  open,
  send,
  busy,
  error,
}: {
  mode: Form;
  edit?: Item;
  open: (mode?: Form) => void;
  send: (form: FormData) => void;
  busy: boolean;
  error: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const menu = mode === "edit" || mode === "add";
  return (
    <dialog
      ref={ref}
      aria-labelledby="title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) open();
      }}
    >
      <div className="row">
        <h2 id="title">{titles[mode]}</h2>
        <button aria-label="Close" disabled={busy} onClick={() => open()}>
          <X />
        </button>
      </div>
      {mode === "inbox" ? (
        <p>
          Open your verification link in{" "}
          <a
            target="_blank"
            rel="noreferrer"
            href={
              location.port === "3210"
                ? "http://127.0.0.1:8036"
                : "http://127.0.0.1:8026"
            }
          >
            Campus Mailpit
          </a>{" "}
          within an hour. Already registered? Sign in with your password.
        </p>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            send(new FormData(event.currentTarget));
          }}
        >
          {menu ? (
            <>
              <label>
                Dish name
                <input
                  required
                  name="name"
                  minLength={2}
                  maxLength={65}
                  defaultValue={edit?.name}
                />
              </label>
              <label>
                Description
                <input
                  name="description"
                  maxLength={160}
                  defaultValue={edit?.description}
                />
              </label>
              <label>
                Category
                <select name="category" defaultValue={edit?.category}>
                  {categories.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label>
                Price (₹)
                <input
                  required
                  type="number"
                  min="1"
                  max="10000"
                  step=".01"
                  name="price"
                  defaultValue={edit && edit.price / 100}
                />
              </label>
              <label>
                <input
                  type="checkbox"
                  name="available"
                  defaultChecked={edit?.available ?? true}
                />{" "}
                Available to order
              </label>
            </>
          ) : (
            <>
              {mode === "verify" ? (
                <p>Enter the password you used to register.</p>
              ) : (
                <label>
                  Email
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    name="email"
                    maxLength={254}
                  />
                </label>
              )}
              <label>
                Password
                <input
                  type="password"
                  required
                  minLength={12}
                  maxLength={128}
                  name="password"
                  autoComplete={
                    mode === "register" ? "new-password" : "current-password"
                  }
                />
              </label>
              <small>Use at least 12 characters.</small>
            </>
          )}
          <button disabled={busy} className="primary">
            {menu ? "Save dish" : titles[mode]}
          </button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {!menu && (
        <button
          className="switch"
          disabled={busy}
          onClick={() => open(mode === "login" ? "register" : "login")}
        >
          {mode === "login" ? "Create student account" : "Back to sign in"}
        </button>
      )}
    </dialog>
  );
}
