import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { InstagramIcon, LinkedInIcon } from "@/components/ui/icons";

export async function Footer() {
  const t = await getTranslations("footer");

  return (
    <footer className="bg-text-primary">
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-4 px-6 py-6">
        <div className="flex w-full flex-col justify-between gap-5 text-others-grey-100 md:flex-row">
          <div className="flex w-full flex-col gap-5">
            <Image
              src="/brand/png/uae-resell-isologotype.png"
              alt="Off Plan International"
              width={200}
              height={50}
              className="h-auto w-[200px]"
            />
            <div className="flex items-center gap-5">
              <div className="flex flex-col gap-2">
                <p className="font-body text-base font-light text-others-white">
                  {t("live_support")}
                </p>
                <a
                  href="mailto:sales@offplaninternational.com?subject=Off%20Plan%20Site%20Contact"
                  className="font-heading text-base font-light text-others-white no-underline hover:text-primary-main hover:underline"
                >
                  sales@offplaninternational.com
                </a>
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <p className="font-body text-base font-light text-others-grey-100">
                {t("follow_us")}
              </p>
              <div className="flex items-center gap-3 text-others-white">
                <a
                  href="https://www.instagram.com/offplaninternational/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-others-white hover:text-primary-main"
                >
                  <InstagramIcon />
                </a>
                <a
                  href="#"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-others-white hover:text-primary-main"
                >
                  <LinkedInIcon />
                </a>
              </div>
            </div>
          </div>

          <div className="flex w-full justify-between gap-6 md:justify-end">
            <div className="flex flex-col gap-2">
              <p className="font-body text-base font-light text-primary-main">
                {t("quick_search")}
              </p>
              <div className="flex flex-col gap-2">
                <Link
                  href="/"
                  className="font-heading text-base font-light text-others-white no-underline hover:text-primary-main hover:underline"
                >
                  {t("home")}
                </Link>
                <Link
                  href="/listings"
                  className="font-heading text-base font-light text-others-white no-underline hover:text-primary-main hover:underline"
                >
                  {t("listings")}
                </Link>
                <Link
                  href="#"
                  className="font-heading text-base font-light text-others-white no-underline hover:text-primary-main hover:underline"
                >
                  {t("developments")}
                </Link>
                <Link
                  href="#"
                  className="font-heading text-base font-light text-others-white no-underline hover:text-primary-main hover:underline"
                >
                  {t("developers")}
                </Link>
                <Link
                  href="#"
                  className="font-heading text-base font-light text-others-white no-underline hover:text-primary-main hover:underline"
                >
                  {t("communities")}
                </Link>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <p className="font-body text-base font-light text-primary-main">
                {t("legal")}
              </p>
              <div className="flex flex-col gap-2">
                <Link
                  href="#"
                  className="font-heading text-base font-light text-others-white no-underline hover:text-primary-main hover:underline"
                >
                  {t("terms")}
                </Link>
                <Link
                  href="#"
                  className="font-heading text-base font-light text-others-white no-underline hover:text-primary-main hover:underline"
                >
                  {t("privacy")}
                </Link>
                <Link
                  href="#"
                  className="font-heading text-base font-light text-others-white no-underline hover:text-primary-main hover:underline"
                >
                  {t("contact")}
                </Link>
                <Link
                  href="#"
                  className="font-heading text-base font-light text-others-white no-underline hover:text-primary-main hover:underline"
                >
                  {t("faq")}
                </Link>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <p className="font-body text-base font-light text-primary-main">
                {t("other_links")}
              </p>
              <div className="flex flex-col gap-2">
                <Link
                  href="#"
                  className="font-heading text-base font-light text-others-white no-underline hover:text-primary-main hover:underline"
                >
                  {t("market_news")}
                </Link>
              </div>
            </div>
          </div>
        </div>

        <div className="h-px w-full bg-others-grey-100" />

        <p className="font-body text-base font-light text-others-white">
          {t("copyright")}
        </p>
      </div>
    </footer>
  );
}
