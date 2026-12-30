import { Suspense } from "react";
import type { Metadata } from "next";
import MyLearningClient from "@/components/shiurim/MyLearningClient";
import { getLearningSefarim } from "@/lib/learningData";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: { absolute: "My Learning | Rabbi Odom Silverstein" },
  description: "Track your Torah learning progress across all of Rabbi Silverstein's shiurim.",
};

export default async function MyLearningPage() {
  const sefarim = await getLearningSefarim();
  return (
    <Suspense fallback={<main className="min-h-screen bg-cream" />}>
      <MyLearningClient sefarim={sefarim} />
    </Suspense>
  );
}
