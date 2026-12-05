import { Icon } from "./Icon";
import type { OrderStatus } from "../api/types";

const STEPS: OrderStatus[] = ["Received", "Processing", "Ready", "Claimed"];

export function StatusStepper({ status }: { status: OrderStatus }) {
  const currentIndex = STEPS.indexOf(status);
  return (
    <div className="stepper">
      {STEPS.map((step, index) => (
        <div
          key={step}
          className={`step${index < currentIndex ? " done" : ""}${
            index === currentIndex ? " current" : ""
          }`}
        >
          <div className="step-dot">
            {index < currentIndex ? <Icon name="check" size={13} /> : index + 1}
          </div>
          <div className="step-label">{step}</div>
        </div>
      ))}
    </div>
  );
}
