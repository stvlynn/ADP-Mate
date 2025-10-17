import React, { useEffect } from 'react';
import { pinwheel } from 'ldrs';

interface LoadingSpinnerProps {
  size?: string;
  stroke?: string;
  speed?: string;
  color?: string;
  className?: string;
}

const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({
  size = "35",
  stroke = "3.5",
  speed = "0.9",
  color = "#6b7280", // Using gray color for neutral loading indicator
  className = ""
}) => {
  useEffect(() => {
    // Register the pinwheel component
    pinwheel.register();
  }, []);

  return (
    <div className={`loading-spinner-container ${className}`}>
      {React.createElement('l-pinwheel', {
        size,
        stroke,
        speed,
        color
      })}
    </div>
  );
};

export default LoadingSpinner;
