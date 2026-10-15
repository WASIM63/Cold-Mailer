import './globals.css';

export const metadata = {
  title: 'Cold Mailer — Bulk Cold Email Automation',
  description: 'Send personalized cold emails with resume attachments to companies in bulk. Powered by Gmail SMTP.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
