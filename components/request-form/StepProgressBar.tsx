import { Check } from "lucide-react";

interface Step {
  id: number;
  name: string;
  description: string;
}

interface StepProgressBarProps {
  steps: Step[];
  currentStep: number;
  /** highest step the user has successfully validated (filled all required fields) */
  highestReached: number;
  onStepClick: (stepId: number) => void;
}

export function StepProgressBar({
  steps,
  currentStep,
  highestReached,
  onStepClick,
}: StepProgressBarProps) {
  return (
    <div className="w-full py-2 px-1">
      <div className="flex items-start justify-between relative px-1 sm:px-6">
        {/* Background track */}
        <div className="absolute top-4 sm:top-5 left-[8%] right-[8%] h-[2px] bg-gray-200 rounded-full z-[1]" />
        {/* Progress fill */}
        <div
          className="absolute top-4 sm:top-5 left-[8%] h-[2px] bg-[#C41E3A] rounded-full z-[2] transition-all duration-500 ease-in-out"
          style={{
            width: `${(Math.max(0, currentStep - 1) / (steps.length - 1)) * 84}%`,
          }}
        />

        {steps.map((step) => {
          const isCompleted = currentStep > step.id;
          const isCurrent = currentStep === step.id;
          const isReachable = step.id <= highestReached + 1;
          const canClick =
            step.id !== currentStep &&
            (isCompleted || step.id <= highestReached + 1);

          return (
            <div
              key={step.id}
              className="flex flex-col items-center relative z-10 w-10 sm:w-32"
            >
              <button
                type="button"
                disabled={!canClick}
                onClick={() => canClick && onStepClick(step.id)}
                className={`
 w-8 h-8 sm:w-10 sm:h-10 text-xs sm:text-sm rounded-full flex items-center justify-center font-bold transition-all select-none shrink-0
 ${
   isCompleted
     ? "bg-[#C41E3A] text-white border-2 border-[#C41E3A] cursor-pointer hover:bg-[#A01830]"
     : isCurrent
       ? "bg-[#C41E3A] text-white ring-4 ring-[#C41E3A]/20 shadow-md cursor-default"
       : isReachable
         ? "bg-white text-gray-500 border-2 border-gray-300 hover:border-[#C41E3A] hover:text-[#C41E3A] cursor-pointer"
         : "bg-white text-gray-300 border-2 border-gray-200 cursor-not-allowed"
 }
 `}
                aria-label={`Step ${step.id}: ${step.name}`}
                aria-current={isCurrent ? "step" : undefined}
                title={
                  !canClick && step.id > highestReached + 1
                    ? "Complete previous steps first"
                    : step.name
                }
              >
                <span className="flex items-center justify-center w-full h-full leading-none">
                  {isCompleted ? <Check className="w-4 h-4 sm:w-5 sm:h-5" /> : step.id}
                </span>
              </button>

              <div className="mt-2 text-center hidden sm:block">
                <p
                  className={`text-[13px] leading-tight transition-colors ${
                    isCurrent
                      ? "font-bold text-[#C41E3A]"
                      : isCompleted
                        ? "font-semibold text-gray-900"
                        : "text-gray-400"
                  }`}
                >
                  {step.name}
                </p>
                <p className="text-[11px] text-gray-400 mt-0.5 leading-tight">
                  {step.description}
                </p>
              </div>
            </div>
          );
        })}
      </div>
      <p className="sm:hidden text-center mt-2 text-xs font-semibold text-[#C41E3A]">
        Step {currentStep} of {steps.length}: {steps[currentStep - 1]?.name}
      </p>
    </div>
  );
}
