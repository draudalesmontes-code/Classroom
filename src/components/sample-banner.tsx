export function SampleBanner({ model }: { model: string }) {
  return (
    <p className="banner" role="status">
      The sample planner arranged this from your sources. Set OPENAI_API_KEY and later plans use {model}.
    </p>
  );
}
