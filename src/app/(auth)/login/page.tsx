import type { Metadata } from "next";
import { Logo } from "@/components/logo";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Acceder" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : "/";
  return (
    <main className="relative flex min-h-full items-center justify-center overflow-hidden px-4 py-16">
      <div
        className="pointer-events-none absolute -top-40 left-1/2 h-[480px] w-[800px] -translate-x-1/2 rounded-full opacity-40 blur-3xl"
        style={{ background: "radial-gradient(closest-side, var(--accent-soft), transparent)" }}
      />
      <div className="relative w-full max-w-sm animate-slide-up">
        <div className="mb-8 flex flex-col items-center text-center">
          <Logo size={40} />
          <h1 className="mt-4 text-xl font-semibold tracking-tight">Bienvenido a Capri</h1>
          <p className="mt-1 text-sm text-muted">Tu asistente personal con IA, proyectos y automatizaciones.</p>
        </div>
        <LoginForm next={next} authError={sp.error === "auth"} />
      </div>
    </main>
  );
}
