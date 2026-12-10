import type { Metadata } from "next";
import { Learn } from "@/components/learn/learn";

export const metadata: Metadata = {
  title: "Learn",
  description: "Magnitude, depth, plate boundaries, aftershocks and earthquake safety, explained alongside fifty years of real data.",
};

export default function LearnPage() {
  return <Learn />;
}
