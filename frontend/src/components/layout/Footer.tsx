export function Footer() {
  return (
    <footer className="border-t border-stone-200/70 bg-white px-4 lg:px-6 py-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-xs text-stone-500">
        <span>SplitSync &copy; {new Date().getFullYear()}</span>
        <span>Built with React, TypeScript and Prisma</span>
      </div>
    </footer>
  );
}
