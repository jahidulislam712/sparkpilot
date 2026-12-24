"use client";

import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createBotSchema,
  Permission,
  type BotResource,
  type CreateBotInput,
} from "@sparkpilot/shared";
import { Bot, Loader2, Plus } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { ConfirmDialog } from "../../../../../components/confirm-dialog";
import { Can, useOrg } from "../../../../../components/org/org-provider";
import { Button } from "../../../../../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../../../../../components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "../../../../../components/ui/dialog";
import { Input } from "../../../../../components/ui/input";
import { Label } from "../../../../../components/ui/label";
import { ApiError } from "../../../../../lib/api-client";
import {
  createOrganizationBot,
  deleteOrganizationBot,
  fetchOrganizationBots,
  updateOrganizationBot,
  type BotListResponse,
} from "../../../../../lib/bot-api";
import { queryKeys } from "../../../../../lib/query-keys";

function errorDetail(error: unknown): string {
  return error instanceof ApiError ? error.detail : "Request failed";
}

type CreateBotFormInput = z.input<typeof createBotSchema>;

export default function BotsPage() {
  const { organization } = useOrg();
  const orgId = organization?.id;
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);

  const botsQuery = useQuery({
    queryKey: orgId ? queryKeys.bots.list(orgId) : ["bots", "disabled"],
    queryFn: () => fetchOrganizationBots(orgId as string),
    enabled: orgId !== undefined,
  });

  const createForm = useForm<CreateBotFormInput, unknown, CreateBotInput>({
    resolver: zodResolver(createBotSchema),
    defaultValues: {
      name: "",
      allowedDomains: [],
      systemPrompt: "",
      welcomeMessage: "Hi! How can I help?",
      theme: {},
      enabledTools: [],
      isActive: true,
      handoffEnabled: true,
    },
  });

  const createMutation = useMutation({
    mutationFn: (input: CreateBotInput) => createOrganizationBot(orgId as string, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.bots.list(orgId as string) });
      createForm.reset();
      setCreateOpen(false);
      toast.success("Bot created");
    },
    onError: (error) => {
      createForm.setError("root", { message: errorDetail(error) });
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ botId, isActive }: { botId: string; isActive: boolean }) =>
      updateOrganizationBot(orgId as string, botId, { isActive }),
    onMutate: ({ botId, isActive }) => {
      const key = queryKeys.bots.list(orgId as string);
      void queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<BotListResponse>(key);
      queryClient.setQueryData<BotListResponse>(key, (current) =>
        current
          ? {
              ...current,
              data: current.data.map((bot) => (bot.id === botId ? { ...bot, isActive } : bot)),
            }
          : current,
      );
      return { previous };
    },
    onError: (error, _variables, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKeys.bots.list(orgId as string), context.previous);
      }
      toast.error(errorDetail(error));
    },
    onSuccess: () => toast.success("Bot status updated"),
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.bots.list(orgId as string) });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (botId: string) => deleteOrganizationBot(orgId as string, botId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.bots.list(orgId as string) });
      toast.success("Bot deleted");
    },
    onError: (error) => toast.error(errorDetail(error)),
  });

  if (!orgId) {
    return null;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Bots</h1>
          <p className="text-sm text-muted-foreground">{organization.name}</p>
        </div>
        <Can permission={Permission.BOTS_CREATE}>
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button type="button">
                <Plus />
                Create bot
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Create bot</DialogTitle>
                <DialogDescription>Add a chatbot to this organization.</DialogDescription>
              </DialogHeader>
              <form
                className="space-y-4"
                onSubmit={createForm.handleSubmit((input) => createMutation.mutate(input))}
              >
                <div className="space-y-2">
                  <Label htmlFor="bot-name">Name</Label>
                  <Input id="bot-name" autoComplete="off" {...createForm.register("name")} />
                  {createForm.formState.errors.name && (
                    <p className="text-sm text-destructive">
                      {createForm.formState.errors.name.message}
                    </p>
                  )}
                </div>
                {createForm.formState.errors.root && (
                  <p className="text-sm text-destructive">
                    {createForm.formState.errors.root.message}
                  </p>
                )}
                <DialogFooter>
                  <DialogTrigger asChild>
                    <Button type="button" variant="outline">
                      Cancel
                    </Button>
                  </DialogTrigger>
                  <Button type="submit" disabled={createMutation.isPending}>
                    {createMutation.isPending && <Loader2 className="animate-spin" />}
                    Create bot
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </Can>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Organization bots</CardTitle>
        </CardHeader>
        <CardContent>
          {botsQuery.isPending ? (
            <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="animate-spin" />
              Loading bots...
            </div>
          ) : botsQuery.isError ? (
            <div className="space-y-2">
              <p className="text-sm text-destructive">We could not load bots.</p>
              <Button type="button" variant="outline" onClick={() => void botsQuery.refetch()}>
                Retry
              </Button>
            </div>
          ) : botsQuery.data?.data.length === 0 ? (
            <div className="rounded-md border border-dashed px-6 py-10 text-center">
              <Bot className="mx-auto h-8 w-8 text-muted-foreground" />
              <p className="mt-3 font-medium">No bots yet</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Create your first chatbot for this organization.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full text-sm">
                <thead className="border-b bg-muted/40">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">Name</th>
                    <th className="px-3 py-2 text-left font-medium">Status</th>
                    <th className="px-3 py-2 text-left font-medium">Created</th>
                    <th className="px-3 py-2 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {botsQuery.data?.data.map((bot: BotResource) => (
                    <tr key={bot.id} className="border-b last:border-0">
                      <td className="px-3 py-3 font-medium">
                        <Link
                          href={`/dashboard/${orgId}/bots/${bot.id}`}
                          className="hover:underline"
                        >
                          {bot.name}
                        </Link>
                      </td>
                      <td className="px-3 py-3">
                        <Can
                          permission={Permission.BOTS_UPDATE}
                          fallback={
                            <span className="text-muted-foreground">
                              {bot.isActive ? "Active" : "Inactive"}
                            </span>
                          }
                        >
                          <button
                            type="button"
                            role="switch"
                            aria-label={`Toggle ${bot.name}`}
                            aria-checked={bot.isActive}
                            disabled={statusMutation.isPending}
                            onClick={() =>
                              statusMutation.mutate({
                                botId: bot.id,
                                isActive: !bot.isActive,
                              })
                            }
                            className={`relative h-6 w-11 rounded-full transition-colors ${
                              bot.isActive ? "bg-primary" : "bg-muted"
                            }`}
                          >
                            <span
                              className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow transition-transform ${
                                bot.isActive ? "left-6" : "left-1"
                              }`}
                            />
                          </button>
                        </Can>
                      </td>
                      <td className="px-3 py-3 text-muted-foreground">
                        {new Date(bot.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-3 py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <Can permission={Permission.BOTS_UPDATE}>
                            <Button asChild type="button" variant="outline" size="sm">
                              <Link href={`/dashboard/${orgId}/bots/${bot.id}`}>Settings</Link>
                            </Button>
                          </Can>
                          <Can permission={Permission.BOTS_DELETE}>
                            <ConfirmDialog
                              title="Delete bot?"
                              description={`This soft-deletes ${bot.name}. It will no longer be available to widget users.`}
                              confirmLabel="Delete"
                              destructive
                              onConfirm={() => deleteMutation.mutate(bot.id)}
                            >
                              <Button
                                type="button"
                                variant="destructive"
                                size="sm"
                                disabled={deleteMutation.isPending}
                              >
                                Delete
                              </Button>
                            </ConfirmDialog>
                          </Can>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
