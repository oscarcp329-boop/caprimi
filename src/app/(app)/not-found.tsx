import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center p-10 text-center">
      <p className="text-sm text-subtle">404</p>
      <h1 className="mt-1 text-lg font-semibold">No encontrado</h1>
      <Link href="/" className="mt-4 text-sm text-accent">
        Volver al inicio
      </Link>
    </div>
  );
}
