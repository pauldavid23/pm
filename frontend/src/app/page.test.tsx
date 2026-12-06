import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Home from "@/app/page";
import { installFakeApi } from "@/test/fakeApi";

let api: ReturnType<typeof installFakeApi>;

beforeEach(() => {
  api = installFakeApi();
});

const signIn = async (username: string, password: string) => {
  const usernameInput = await screen.findByLabelText("Username");
  const passwordInput = screen.getByLabelText("Password");
  await userEvent.clear(usernameInput);
  await userEvent.type(usernameInput, username);
  await userEvent.clear(passwordInput);
  await userEvent.type(passwordInput, password);
  await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
};

describe("Home", () => {
  it("shows the login form when signed out", async () => {
    render(<Home />);
    expect(await screen.findByRole("button", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.queryByTestId(/column-/)).not.toBeInTheDocument();
  });

  it("prefills the test credentials so one click signs in", async () => {
    render(<Home />);
    expect(await screen.findByLabelText("Username")).toHaveValue("user");
    expect(screen.getByLabelText("Password")).toHaveValue("password");

    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findAllByTestId(/column-/)).toHaveLength(5);
  });

  it("shows the board when already signed in", async () => {
    api.signedIn = true;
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
