import { Suspense } from "react";
import type { Metadata } from "next";
import SignupForm from "@/components/forms/signup-form";

export const metadata: Metadata = {
  title: "Create organization",
};

export default function SignupPage() {
  return (
    <Suspense fallback={null}>
      <SignupForm />
    </Suspense>
  );
}
