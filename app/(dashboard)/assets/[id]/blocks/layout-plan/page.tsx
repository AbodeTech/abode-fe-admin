"use client";

import { useParams } from "next/navigation";

import { LayoutReview } from "@/features/assets";

/** Review the estate's layout plan draft. Under Blocks & Plots, so that tab stays selected. */
export default function AssetLayoutPlanReviewPage() {
  const { id } = useParams<{ id: string }>();

  return <LayoutReview assetId={id} />;
}
