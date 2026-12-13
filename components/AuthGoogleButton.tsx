import React from 'react';
import { getGoogleLoginUrl } from '@/services/auth.service';

export default function AuthGoogleButton() {
  const handleClick = () => {
    // Direct the browser to the backend Google auth endpoint
    const url = getGoogleLoginUrl();
    // Use location.assign to keep history navigation consistent
    window.location.assign(url);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className="btn-google mt-4 w-full flex items-center justify-center"
    >
      <svg
        className="mr-2 h-5 w-5"
        viewBox="0 0 533.5 544.3"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M533.5 278.4c0-17.7-1.5-35-4.4-51.8H272v97.9h146.9c-6.4 34.6-25.8 63.9-55 83.5v69.5h88.9c52-47.9 81.7-118.5 81.7-199.1z"
          fill="#4285F4"
        />
        <path
          d="M272 544.3c73.8 0 135.7-24.5 180.9-66.5l-88.9-69.5c-24.7 16.6-56.3 26.4-92 26.4-70.9 0-131-47.8-152.5-112.1H27.3v70.7c45.1 89.6 138.6 151 244.7 151z"
          fill="#34A853"
        />
        <path
          d="M119.5 322.6c-10.3-30.9-10.3-64.2 0-95.1V156.8H27.3c-41.5 81.2-41.5 176.2 0 257.4l92.2-71.6z"
          fill="#FBBC05"
        />
        <path
          d="M272 107.7c39.9-.6 78.5 15.2 107.5 43.4l80.3-80.3C406.9 21 340.4-1.8 272 0 165.9 0 72.4 61.4 27.3 156.8l92.2 71.6C141 155.4 201.1 107.7 272 107.7z"
          fill="#EA4335"
        />
      </svg>
      Sign in with Google
    </button>
  );
}
