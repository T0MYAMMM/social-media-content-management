"use client";

import * as React from "react";
import { nid } from "@/components/templates/personal-brand/shared/store";
import type { ContentIdea, IdeaStatus, Platform } from "@/components/templates/personal-brand/shared/types";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { useT } from "@/lib/i18n/provider";

const STATUSES: IdeaStatus[] = ["spark", "exploring", "approved", "archived"];

/**
 * Dialog form to create or edit a ContentIdea. On submit it builds a fully
 * formed ContentIdea and hands it to `onSubmit` (which dispatches idea.upsert).
 */
export function IdeaFormDialog({
  open,
  onOpenChange,
  initial,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: ContentIdea | null;
  onSubmit: (idea: ContentIdea) => void;
}) {
  const isEdit = Boolean(initial);
  const t = useT();
  const i18n = t.ideas;
  const [title, setTitle] = React.useState("");
  const [hook, setHook] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [platform, setPlatform] = React.useState<Platform | "none">("none");
  const [tags, setTags] = React.useState("");
  const [score, setScore] = React.useState(50);
  const [status, setStatus] = React.useState<IdeaStatus>("spark");

  // Re-seed local state whenever the dialog opens (or the target idea changes).
  const [prevSeed, setPrevSeed] = React.useState<{ open: boolean; initial?: ContentIdea | null }>({
    open: false,
    initial: null,
  });
  if (prevSeed.open !== open || prevSeed.initial !== initial) {
    setPrevSeed({ open, initial });
    if (open) {
      setTitle(initial?.title ?? "");
      setHook(initial?.hook ?? "");
      setNotes(initial?.notes ?? "");
      setPlatform(initial?.platform ?? "none");
      setTags((initial?.tags ?? []).join(", "));
      setScore(initial?.score ?? 50);
      setStatus(initial?.status ?? "spark");
    }
  }

  const submit = () => {
    if (!title.trim()) return;
    const tagList = tags
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    const idea: ContentIdea = {
      id: initial?.id ?? nid("idea"),
      title: title.trim(),
      hook: hook.trim(),
      notes: notes.trim(),
      status,
      source: initial?.source ?? "manual",
      platform: platform === "none" ? undefined : platform,
      tags: tagList,
      score,
      createdAt: initial?.createdAt ?? Date.now(),
    };
    onSubmit(idea);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? i18n.editTitle : i18n.newTitle}</DialogTitle>
          <DialogDescription>{isEdit ? i18n.editDescription : i18n.newDescription}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-1">
          <div className="space-y-1.5">
            <Label htmlFor="idea-title">{i18n.titleLabel}</Label>
            <Input
              id="idea-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={i18n.titlePlaceholder}
              autoFocus
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="idea-hook">{i18n.hook}</Label>
            <Input
              id="idea-hook"
              value={hook}
              onChange={(e) => setHook(e.target.value)}
              placeholder={i18n.hookPlaceholder}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="idea-notes">{i18n.notes}</Label>
            <Textarea
              id="idea-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={i18n.notesPlaceholder}
              rows={3}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="idea-platform">{i18n.platform}</Label>
              <Select value={platform} onValueChange={(v) => setPlatform(v as Platform | "none")}>
                <SelectTrigger id="idea-platform" className="w-full">
                  <SelectValue placeholder={i18n.any} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{i18n.anyPlatform}</SelectItem>
                  <SelectItem value="instagram">Instagram</SelectItem>
                  <SelectItem value="threads">Threads</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="idea-status">{i18n.status}</Label>
              <Select value={status} onValueChange={(v) => setStatus(v as IdeaStatus)}>
                <SelectTrigger id="idea-status" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {t.ideaStatus[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="idea-tags">{i18n.tags}</Label>
            <Input
              id="idea-tags"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder={i18n.tagsPlaceholder}
            />
            <p className="text-xs text-muted-foreground">{i18n.tagsHint}</p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label id="idea-score-label">{i18n.scoreLabel}</Label>
              <span className="text-sm font-medium text-brand">{score}</span>
            </div>
            <Slider
              aria-labelledby="idea-score-label"
              value={[score]}
              min={0}
              max={100}
              step={1}
              onValueChange={(v) => setScore(v[0] ?? 0)}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t.common.cancel}
          </Button>
          <Button
            className="bg-brand text-brand-foreground hover:bg-brand/90"
            onClick={submit}
            disabled={!title.trim()}
          >
            {isEdit ? i18n.saveChanges : i18n.createIdea}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
