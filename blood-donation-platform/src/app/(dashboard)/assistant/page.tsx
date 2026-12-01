import AssistantChat from "@/components/assistant/AssistantChat";

export default function AssistantPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-5 px-4 py-10">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Blood donation assistant</h1>
        <p className="text-sm text-slate-500">
          Ask about eligibility, your next donation date or open requests. Answers use your own data.
        </p>
      </div>
      <AssistantChat />
    </main>
  );
}