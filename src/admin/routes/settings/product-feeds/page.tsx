import { defineRouteConfig } from "@medusajs/admin-sdk";
import { ArrowPath, Rss } from "@medusajs/icons";
import {
  Badge,
  Button,
  Container,
  Copy,
  Heading,
  StatusBadge,
  Table,
  Text,
  toast,
  Tooltip,
} from "@medusajs/ui";
import { useTranslation } from "react-i18next";
import { useGenerateProductFeed, useProductFeeds } from "../../../lib/queries";
import type { AdminProductFeed } from "../../../lib/types";

// The URL the crawler fetches: absolute when backendUrl is set, else on this
// admin's own origin (the admin and the API usually share it).
const absoluteUrl = (url: string) =>
  /^https?:\/\//.test(url) ? url : `${window.location.origin}${url}`;

const FeedStatus = ({ feed }: { feed: AdminProductFeed }) => {
  const { t } = useTranslation();

  if (feed.error) {
    return (
      <Tooltip content={feed.error}>
        <StatusBadge color="red">
          {t("topojsProductFeed.status.failed")}
        </StatusBadge>
      </Tooltip>
    );
  }

  return feed.generated_at ? (
    <StatusBadge color="green">{t("topojsProductFeed.status.ok")}</StatusBadge>
  ) : (
    <StatusBadge color="grey">
      {t("topojsProductFeed.status.pending")}
    </StatusBadge>
  );
};

const ProductFeedsPage = () => {
  const { t, i18n } = useTranslation();
  const { data, isLoading } = useProductFeeds();
  const { mutate: generate, isPending, variables } = useGenerateProductFeed();
  const feeds = data?.product_feeds ?? [];

  const onGenerate = (handle: string) =>
    generate(handle, {
      onSuccess: ({ product_feed }) =>
        toast.success(
          t("topojsProductFeed.toast.generated", {
            handle,
            count: product_feed.item_count,
          }),
        ),
      onError: (error) =>
        toast.error(
          t("topojsProductFeed.toast.failed", {
            handle,
            message: error.message,
          }),
        ),
    });

  return (
    <Container className="divide-y p-0">
      <div className="px-6 py-4">
        <Heading>{t("topojsProductFeed.title")}</Heading>
        <Text size="small" className="text-ui-fg-subtle">
          {t("topojsProductFeed.description")}
        </Text>
      </div>
      {!isLoading && !feeds.length ? (
        <div className="px-6 py-4">
          <Text size="small" className="text-ui-fg-muted">
            {t("topojsProductFeed.empty")}
          </Text>
        </div>
      ) : (
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.HeaderCell>
                {t("topojsProductFeed.fields.feed")}
              </Table.HeaderCell>
              <Table.HeaderCell>
                {t("topojsProductFeed.fields.channel")}
              </Table.HeaderCell>
              <Table.HeaderCell>
                {t("topojsProductFeed.fields.items")}
              </Table.HeaderCell>
              <Table.HeaderCell>
                {t("topojsProductFeed.fields.generatedAt")}
              </Table.HeaderCell>
              <Table.HeaderCell>
                {t("topojsProductFeed.fields.status")}
              </Table.HeaderCell>
              <Table.HeaderCell>
                {t("topojsProductFeed.fields.url")}
              </Table.HeaderCell>
              <Table.HeaderCell />
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {feeds.map((feed) => {
              const url = absoluteUrl(feed.url);

              return (
                <Table.Row key={feed.handle}>
                  <Table.Cell>
                    <div className="flex items-center gap-x-2">
                      <Text size="small" weight="plus">
                        {feed.handle}
                      </Text>
                      <Badge size="2xsmall">{feed.format.toUpperCase()}</Badge>
                    </div>
                  </Table.Cell>
                  <Table.Cell>
                    {t(`topojsProductFeed.channels.${feed.channel}`)}
                    {feed.country_code
                      ? ` · ${feed.country_code.toUpperCase()}`
                      : ""}
                    {feed.locale ? ` · ${feed.locale}` : ""}
                  </Table.Cell>
                  <Table.Cell>{feed.item_count}</Table.Cell>
                  <Table.Cell>
                    {feed.generated_at
                      ? new Date(feed.generated_at).toLocaleString(
                          i18n.language,
                        )
                      : t("topojsProductFeed.never")}
                  </Table.Cell>
                  <Table.Cell>
                    <FeedStatus feed={feed} />
                  </Table.Cell>
                  <Table.Cell>
                    <div className="flex items-center gap-x-1">
                      <a
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="txt-compact-small text-ui-fg-interactive hover:text-ui-fg-interactive-hover max-w-[260px] truncate"
                      >
                        {url}
                      </a>
                      <Copy content={url} />
                    </div>
                  </Table.Cell>
                  <Table.Cell className="text-right">
                    <Button
                      size="small"
                      variant="secondary"
                      isLoading={isPending && variables === feed.handle}
                      disabled={isPending}
                      onClick={() => onGenerate(feed.handle)}
                    >
                      <ArrowPath />
                      {t("topojsProductFeed.generate")}
                    </Button>
                  </Table.Cell>
                </Table.Row>
              );
            })}
          </Table.Body>
        </Table>
      )}
    </Container>
  );
};

export const config = defineRouteConfig({
  label: "topojsProductFeed.title",
  translationNs: "translation",
  icon: Rss,
});

export const handle = {
  breadcrumb: () => "Product feeds",
};

export default ProductFeedsPage;
