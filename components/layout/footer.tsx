import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { InstagramIcon, LinkedInIcon } from "@/components/ui/icons";
import { Logo } from "@/components/brand/logo";

export async function Footer() {
  const t = await getTranslations("footer");
  const mt = await getTranslations("marketing.nav");

  return (
    <footer className="bg-primary-dark print:hidden">
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-4 px-6 py-6">
        <div className="flex w-full flex-col justify-between gap-5 text-others-grey-100 md:flex-row">
          <div className="flex w-full flex-col gap-5">
            <Logo tone="dark" className="text-2xl" markClassName="size-10" />
            <div className="flex items-center gap-5">
              <div className="flex flex-col gap-2">
                <p className="font-body text-base font-light text-others-white">
                  {t("live_support")}
                </p>
                <a
                  href="mailto:sales@offplaninternational.com?subject=Off%20Plan%20Site%20Contact"
                  className="font-heading text-base font-light text-others-white no-underline hover:text-sand hover:underline"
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
                  className="text-others-white hover:text-sand"
                >
                  <InstagramIcon />
                </a>
                <a
                  href="#"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-others-white hover:text-sand"
                >
                  <LinkedInIcon />
                </a>
              </div>
            </div>
          </div>

          <div className="flex w-full justify-between gap-6 md:justify-end">
            <div className="flex flex-col gap-2">
              <p className="font-body text-base font-light text-sand">
                {t("quick_search")}
              </p>
              <div className="flex flex-col gap-2">
                <Link
                  href="/"
                  className="font-heading text-base font-light text-others-white no-underline hover:text-sand hover:underline"
                >
                  {t("home")}
                </Link>
                <Link
                  href="/listings"
                  className="font-heading text-base font-light text-others-white no-underline hover:text-sand hover:underline"
                >
                  {t("listings")}
                </Link>
                <Link
                  href="/categories"
                  className="font-heading text-base font-light text-others-white no-underline hover:text-sand hover:underline"
                >
                  {mt("categories")}
                </Link>
                <Link
                  href="/how-it-works"
                  className="font-heading text-base font-light text-others-white no-underline hover:text-sand hover:underline"
                >
                  {mt("howItWorks")}
                </Link>
                <Link
                  href="/features"
                  className="font-heading text-base font-light text-others-white no-underline hover:text-sand hover:underline"
                >
                  {mt("features")}
                </Link>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <p className="font-body text-base font-light text-sand">
                {t("legal")}
              </p>
              <div className="flex flex-col gap-2">
                <Link
                  href="#"
                  className="font-heading text-base font-light text-others-white no-underline hover:text-sand hover:underline"
                >
                  {t("terms")}
                </Link>
                <Link
                  href="#"
                  className="font-heading text-base font-light text-others-white no-underline hover:text-sand hover:underline"
                >
                  {t("privacy")}
                </Link>
                <Link
                  href="#"
                  className="font-heading text-base font-light text-others-white no-underline hover:text-sand hover:underline"
                >
                  {t("contact")}
                </Link>
                <Link
                  href="/faq"
                  className="font-heading text-base font-light text-others-white no-underline hover:text-sand hover:underline"
                >
                  {t("faq")}
                </Link>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <p className="font-body text-base font-light text-sand">
                {t("other_links")}
              </p>
              <div className="flex flex-col gap-2">
                <Link
                  href="/about"
                  className="font-heading text-base font-light text-others-white no-underline hover:text-sand hover:underline"
                >
                  {mt("about")}
                </Link>
                <Link
                  href="/drivers"
                  className="font-heading text-base font-light text-others-white no-underline hover:text-sand hover:underline"
                >
                  {t("drive_with_us")}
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
