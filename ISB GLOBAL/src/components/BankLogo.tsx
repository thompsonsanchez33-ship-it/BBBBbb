export function BankLogo({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect x="2" y="2" width="32" height="32" rx="6" stroke="#F59E0B" strokeWidth="2" />
      <path d="M10 25V11H15.5V25H10Z" fill="#F8FAFC" />
      <path d="M18.5 11H26V15.5H21.5V17.5H25.5V21.5H21.5V25H18.5V11Z" fill="#F59E0B" />
    </svg>
  );
}
