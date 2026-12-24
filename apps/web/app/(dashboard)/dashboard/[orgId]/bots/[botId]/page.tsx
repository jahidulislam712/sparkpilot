"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { updateBotSchema, Permission, type UpdateBotInput } from "@sparkpilot/shared";
import { Copy, Loader2 } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { Can, useOrg } from "../../../../../../components/org/org-provider";
import { Button } from "../../../../../../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../../../../../../components/ui/card";
import { Input } from "../../../../../../components/ui/input";
import { Label } from "../../../../../../components/ui/label";
import { ApiError } from "../../../../../../lib/api-client";
import { fetchOrganizationBot, updateOrganizationBot } from "../../../../../../lib/bot-api";
import { queryKeys } from "../../../../../../lib/query-keys";

function errorDetail(error: unknown): string {
  return error instanceof ApiError ? error.detail : "Request failed";
}

function themeText(theme: Record<string, unknown>, key: string, fallback: string): string {
  const value = theme[key];
  return typeof value === "string" ? value : fallback;
}

export default function BotSettingsPage() {
  const params = useParams<{ orgId: string; botId: string }>();
  const { organization } = useOrg();
  const orgId = params.orgId;
  const botId = params.botId;
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<"settings" | "install">("settings");

  const botQuery = useQuery({
    queryKey: queryKeys.bots.detail(orgId, botId),
    queryFn: () => fetchOrganizationBot(orgId, botId),
  });

  const form = useForm<UpdateBotInput>({
    resolver: zodResolver(updateBotSchema),
    defaultValues: {
      name: "",
      allowedDomains: [],
      systemPrompt: "",
      welcomeMessage: "",
      theme: {},
      handoffEnabled: true,
    },
  });

  useEffect(() => {
    if (botQuery.data) {
      form.reset({
        name: botQuery.data.name,
        allowedDomains: [...botQuery.data.allowedDomains],
        systemPrompt: botQuery.data.systemPrompt,
        welcomeMessage: botQuery.data.welcomeMessage,
        theme: botQuery.data.theme,
        handoffEnabled: botQuery.data.handoffEnabled,
      });
    }
  }, [botQuery.data, form]);

  const updateMutation = useMutation({
    mutationFn: (input: UpdateBotInput) => updateOrganizationBot(orgId, botId, input),
    onSuccess: async (updated) => {
      queryClient.setQueryData(queryKeys.bots.detail(orgId, botId), updated);
      await queryClient.invalidateQueries({ queryKey: queryKeys.bots.list(orgId) });
      toast.success("Bot settings updated");
    },
    onError: (error) => toast.error(errorDetail(error)),
  });

  const watchedName = form.watch("name") || botQuery.data?.name || "Support";
  const watchedWelcome =
    form.watch("welcomeMessage") || botQuery.data?.welcomeMessage || "Hi! How can I help?";
  const watchedTheme = form.watch("theme") ?? botQuery.data?.theme ?? {};
  const primaryColor = themeText(watchedTheme, "primaryColor", "#2563eb");
  const backgroundColor = themeText(watchedTheme, "backgroundColor", "#ffffff");
  const textColor = themeText(watchedTheme, "textColor", "#0f172a");

  if (botQuery.isPending) {
    return (
      <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="animate-spin" />
        Loading bot...
      </div>
    );
  }

  if (botQuery.isError || !botQuery.data) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-destructive">We could not load this bot.</p>
        <Button type="button" variant="outline" onClick={() => void botQuery.refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  const bot = botQuery.data;
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const snippet = `<script src="${origin}/widget.js" data-bot-id="${bot.id}" async></script>`;

  function setThemeValue(key: string, value: string) {
    form.setValue("theme", {
      ...(watchedTheme as Record<string, unknown>),
      [key]: value,
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <Link
            href={`/dashboard/${orgId}/bots`}
            className="text-sm text-muted-foreground hover:underline"
          >
            All bots
          </Link>
          <h1 className="mt-1 text-2xl font-semibold">{bot.name}</h1>
          <p className="text-sm text-muted-foreground">{organization?.name}</p>
        </div>
      </div>

      <div className="flex gap-2 border-b">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "settings"}
          onClick={() => setActiveTab("settings")}
          className={`border-b-2 px-3 py-2 text-sm ${
            activeTab === "settings"
              ? "border-primary font-medium"
              : "border-transparent text-muted-foreground"
          }`}
        >
          Settings
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "install"}
          onClick={() => setActiveTab("install")}
          className={`border-b-2 px-3 py-2 text-sm ${
            activeTab === "install"
              ? "border-primary font-medium"
              : "border-transparent text-muted-foreground"
          }`}
        >
          Install
        </button>
      </div>

      {activeTab === "settings" ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <Can permission={Permission.BOTS_UPDATE}>
            <Card>
              <CardHeader>
                <CardTitle>Bot settings</CardTitle>
              </CardHeader>
              <CardContent>
                <form
                  className="space-y-4"
                  onSubmit={form.handleSubmit((input) => updateMutation.mutate(input))}
                >
                  <div className="space-y-2">
                    <Label htmlFor="bot-name">Name</Label>
                    <Input id="bot-name" {...form.register("name")} />
                    {form.formState.errors.name && (
                      <p className="text-sm text-destructive">
                        {form.formState.errors.name.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="allowed-domains">Allowed domains</Label>
                    <Input
                      id="allowed-domains"
                      value={(form.watch("allowedDomains") ?? []).join(", ")}
                      onChange={(event) =>
                        form.setValue(
                          "allowedDomains",
                          event.target.value
                            .split(",")
                            .map((domain) => domain.trim())
                            .filter(Boolean),
                        )
                      }
                      placeholder="example.com, app.example.com"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="welcome-message">Welcome message</Label>
                    <textarea
                      id="welcome-message"
                      className="min-h-20 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm"
                      {...form.register("welcomeMessage")}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="system-prompt">System prompt</Label>
                    <textarea
                      id="system-prompt"
                      className="min-h-32 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm"
                      {...form.register("systemPrompt")}
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="space-y-2">
                      <Label htmlFor="primary-color">Primary color</Label>
                      <Input
                        id="primary-color"
                        type="color"
                        value={primaryColor}
                        onChange={(event) => setThemeValue("primaryColor", event.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="background-color">Background color</Label>
                      <Input
                        id="background-color"
                        type="color"
                        value={backgroundColor}
                        onChange={(event) => setThemeValue("backgroundColor", event.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="text-color">Text color</Label>
                      <Input
                        id="text-color"
                        type="color"
                        value={textColor}
                        onChange={(event) => setThemeValue("textColor", event.target.value)}
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" {...form.register("handoffEnabled")} />
                    Human handoff enabled
                  </label>

                  <Button type="submit" disabled={updateMutation.isPending}>
                    {updateMutation.isPending && <Loader2 className="animate-spin" />}
                    Save settings
                  </Button>
                </form>
              </CardContent>
            </Card>
          </Can>

          <Card>
            <CardHeader>
              <CardTitle>Live preview</CardTitle>
            </CardHeader>
            <CardContent>
              <div
                className="rounded-lg border p-4"
                style={{ backgroundColor, color: textColor }}
                aria-label="Bot appearance preview"
              >
                <div
                  className="mb-3 rounded-md px-3 py-2 font-medium text-white"
                  style={{ backgroundColor: primaryColor }}
                >
                  {watchedName}
                </div>
                <p className="text-sm">{watchedWelcome}</p>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Install widget</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Add this snippet before the closing <code>&lt;/body&gt;</code> tag.
            </p>
            <pre className="overflow-x-auto rounded-md bg-muted p-4 text-sm">
              <code>{snippet}</code>
            </pre>
            <Button
              type="button"
              variant="outline"
              onClick={async () => {
                await navigator.clipboard.writeText(snippet);
                toast.success("Install snippet copied");
              }}
            >
              <Copy />
              Copy snippet
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
