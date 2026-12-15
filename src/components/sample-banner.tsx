export function SampleBanner({ model }: { model: string }) {
  return (
    <p className="banner" role="status">
      The sample planner arranged this from your sources. Save an OpenAI API key in App Secrets and later plans use {model}.
    </p>
  );
}
