import { resumeCreativeCustomerProduction } from "@/server/studio/creative-customer-production";

async function main(): Promise<void> {
  const projectId = process.argv[2] ?? "";
  const userId = process.argv[3] ?? "";
  const centralUserId = process.argv[4] ?? "";
  const result = await resumeCreativeCustomerProduction({ userId, centralUserId, projectId });
  console.log(JSON.stringify({
    status: result.status,
    projectId: result.projectId,
    imageRepeated: Boolean(result.state.steps.image),
    motionImageUrl: result.state.motionImageUrl,
  }));
}

void main();
