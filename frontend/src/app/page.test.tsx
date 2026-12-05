import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Home from "@/app/page";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

// Minimal fake of the backend auth API
let signedIn: boolean;

beforeEach(() => {
  signedIn = false;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/me") {
        return signedIn ? json(200, { username: "user" }) : json(401, {});
      }
      if (url === "/api/login") {
        const { username, password } = JSON.parse(init!.body as string);
        signedIn = username === "user" && password === "password";
        return signedIn ? json(200, { username }) : json(401, {});
      }
      if (url === "/api/logout") {
        signedIn = false;
        return json(200, { ok: true });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    })
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const signIn = async (username: string, password: string) => {
  await userEvent.type(await screen.findByLabelText("Username"), username);
  await userEvent.type(screen.getByLabelText("Password"), password);
  await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
};

describe("Home", () => {
  it("shows the login form when signed out", async () => {
    render(<Home />);
    expect(await screen.findByRole("button", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.queryByTestId(/column-/)).not.toBeInTheDocument();
  });

  it("shows the board when already signed in", async () => {
    signedIn = true;
    render(<Home />);
    expect(await screen.findAllByTestId(/column-/)).toHaveLength(5);
    expect(screen.queryByRole("button", { name: "Sign in" })).not.toBeInTheDocument();
  });

  it("shows an error for wrong credentials", async () => {
    render(<Home />);
    await signIn("user", "wrong");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Invalid username or password"
    );
    expect(screen.queryByTestId(/column-/)).not.toBeInTheDocument();
  });

  it("signs in and out", async () => {
    render(<Home />);
    await signIn("user", "password");
    expect(await screen.findAllByTestId(/column-/)).toHaveLength(5);

    await userEvent.click(screen.getByRole("button", { name: "Log out" }));
    expect(await screen.findByRole("button", { name: "Sign in" })).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith("/api/logout", { method: "POST" });
  });
});
