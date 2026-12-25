import { ClerkProvider } from "@clerk/nextjs";

// ClerkProvider lives here (not root) so ClerkJS is not loaded on public pages.
export default function SignupLayout({ children }: { children: React.ReactNode }) {
  return (
    <ClerkProvider signInUrl="/login" signUpUrl="/signup">
      {children}
    </ClerkProvider>
  );
}
