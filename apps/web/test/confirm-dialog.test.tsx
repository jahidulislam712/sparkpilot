import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ConfirmDialog } from "../components/confirm-dialog";
import { Button } from "../components/ui/button";

describe("ConfirmDialog", () => {
  it("calls onConfirm when the confirm action is selected", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();

    render(
      <ConfirmDialog
        title="Remove member?"
        description="This member will lose access."
        confirmLabel="Remove"
        destructive
        onConfirm={onConfirm}
      >
        <Button type="button">Remove member</Button>
      </ConfirmDialog>,
    );

    await user.click(screen.getByRole("button", { name: "Remove member" }));
    expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Remove", exact: true }));

    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it("does not call onConfirm when the dialog is canceled", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();

    render(
      <ConfirmDialog
        title="Restore organization?"
        description="The organization will become available again."
        confirmLabel="Restore"
        onConfirm={onConfirm}
      >
        <Button type="button">Restore organization</Button>
      </ConfirmDialog>,
    );

    await user.click(screen.getByRole("button", { name: "Restore organization" }));
    expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});
