import { SiGithub } from "@react-icons/all-files/si/SiGithub";
import { Link } from "components/link";
import clsx from "clsx";
import { ThemeButton } from "components/theme-button";
import { FC } from "react";
import { useChatbot } from "components/_stores/chatbot-store";
import { excuseQuizScroll } from "components/quiz/use-scroll-guard";
import { DogIcon } from "components/icons/dog-icon";

type ProfileNavProps = {
  showNav: boolean;
};

export const ProfileNav: FC<ProfileNavProps> = ({ showNav }) => {
  const requestChatbot = useChatbot((state) => state.requestChatbot);

  const handleOpenChatbot = () => {
    excuseQuizScroll();
    // Scroll to terminal section
    const terminalSection = document.getElementById("terminal-section");
    if (terminalSection) {
      terminalSection.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    // Trigger chatbot after a short delay to let scroll complete
    setTimeout(
      () => {
        requestChatbot();
      },
      300
    );
  };

  return (
    <nav className="z-10 ml-auto flex items-center gap-2 pl-4">
      {/* Byte Chatbot Button */}
      <button
        type="button"
        onClick={handleOpenChatbot}
        aria-label="Chat with Byte"
        className={clsx(
          "rounded p-2 text-sky-500 transition-colors d:text-sky-400 d:h:text-sky-300 md:h:text-sky-600",
          showNav ? "h:text-sky-300" : "h:text-sky-600"
        )}
      >
        <span className="sr-only">Chat with Byte</span>
        <DogIcon className="h-5 w-5" />
      </button>

      {/* Theme Toggle */}
      <ThemeButton
        className={clsx(
          "rounded p-2 text-gray-500 transition-colors d:text-gray-300 d:h:text-gray-50 md:h:text-gray-900",
          showNav ? "h:text-gray-200" : "h:text-gray-900"
        )}
        glyphClassName="h-[18px] w-[18px]"
      />

      {/* GitHub Link */}
      <Link
        href="https://github.com/AryanVijaywargia"
        className={clsx(
          "rounded p-2 text-gray-500 transition-colors d:text-gray-300 d:h:text-gray-50 md:h:text-gray-900",
          showNav ? "h:text-gray-200" : "h:text-gray-900"
        )}
      >
        <span className="sr-only">Github</span>
        <SiGithub className="h-5 w-5" />
      </Link>

      {/* Resume CTA */}
      <Link
        href="/resume"
        className="button-rainbow ml-4 hidden whitespace-nowrap px-4 py-1.5 text-sm font-medium tracking-tight text-gray-500 md:flex"
      >
        Resume
      </Link>
    </nav>
  );
};
