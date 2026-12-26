import MultipleLookup from "../components/MultipleLookup";

export default function Home() {
  return (
    <main className="flex h-full w-full flex-col bg-black supports-[height:100dvh]:h-dvh">
      <MultipleLookup colNumber={20} rowNumber="auto" />
    </main>
  );
}
