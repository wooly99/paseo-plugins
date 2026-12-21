import {
  type PluginClientContext,
  type PluginNewWorkspaceItemProps,
  type PluginScreenProps,
  useNewWorkspace,
  usePaseo,
  useProjects,
  useWorkspaceLayout,
} from "@getpaseo/plugin/client";
import { Icon, useToast } from "@getpaseo/plugin/client/ui";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Linking, Platform, Pressable, Text, View } from "react-native";
import {
  createDraftRequest,
  createOnce,
  nativeDraftUrl,
  screenId,
  showExplorer,
} from "./client/workspace";
import { hasWorktreePicker, openAgentDraft, placeWebButton } from "./client/web";
import { compactHeight, compactOffset, fieldGap } from "./client/placement";

function CreateButton({
  onCreated,
  theme,
  layout,
}: PluginNewWorkspaceItemProps & { onCreated: (hostId: string, id: string) => void }) {
  const { host, project, isolation } = useNewWorkspace();
  const paseo = usePaseo();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const selected = useProjects({ hosts: [host.id] }).find((ref) => ref.id === project?.id);
  const anchor = useRef<View>(null);
  const visible = !!project && isolation === "local";
  const nativeCompact = layout.compact && Platform.OS !== "web";
  const [offset, setOffset] = useState<number | null>(null);
  const hidden = nativeCompact && offset === null;
  useLayoutEffect(() => {
    if (visible) return placeWebButton(anchor.current, layout.compact);
  }, [visible, layout.compact]);

  const create = useMemo(
    () =>
      selected &&
      createOnce(paseo.projects.ref(selected), (workspaceId) => {
        // The user may have left the form or switched hosts during creation.
        if (anchor.current) onCreated(host.id, workspaceId);
      }),
    [onCreated, host.id, paseo, selected],
  );

  if (!visible) return null;
  const disabled = hidden || !create || busy;
  async function onPress() {
    if (disabled) return;
    if (hasWorktreePicker(anchor.current) || (nativeCompact && compactOffset(anchor.current) === null)) {
      toast.show("请先选择「项目目录」再创建空工作区", { variant: "info" });
      return;
    }
    setBusy(true);
    try {
      await create();
    } catch (error) {
      toast.show(error instanceof Error ? error.message : "无法创建空工作区", { variant: "error" });
    } finally {
      setBusy(false);
    }
  }
  const button = (
    <Pressable
      ref={Platform.OS === "web" ? undefined : anchor}
      onLayout={nativeCompact ? () => setOffset(compactOffset(anchor.current)) : undefined}
      pointerEvents={hidden ? "none" : "auto"}
      accessible={!hidden}
      accessibilityRole="button"
      accessibilityLabel="空工作区"
      accessibilityHint="在项目目录创建空工作区，查看项目文件和更改"
      accessibilityState={{ busy, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
        // Keep the native pickers in place. Only the button moves into the free space.
        ...(nativeCompact && {
          marginBottom: -compactHeight - fieldGap,
          transform: [{ translateY: offset ?? 0 }],
          zIndex: 1,
        }),
        alignSelf: "center",
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        height: layout.compact ? compactHeight : 32,
        paddingHorizontal: layout.compact ? 12 : 16,
        borderRadius: 999,
        borderWidth: layout.compact ? 0 : 1,
        borderColor: theme.colors.border,
        backgroundColor: pressed || hovered ? theme.colors.surface2 : "transparent",
        opacity: hidden ? 0 : create ? 1 : 0.55,
      })}
    >
      <View style={{ width: 14, alignItems: "center" }}>
        {busy ? (
          <ActivityIndicator color={theme.colors.foregroundMuted} />
        ) : (
          <Icon name="Plus" size={14} color={theme.colors.foregroundMuted} />
        )}
      </View>
      <Text
        numberOfLines={1}
        style={{ fontSize: theme.fontSize?.base ?? 14, fontWeight: "500", color: theme.colors.foregroundMuted }}
      >
        {busy ? "创建中…" : "空工作区"}
      </Text>
    </Pressable>
  );
  return Platform.OS === "web" ? <View ref={anchor}>{button}</View> : button;
}

type OnOpened = (view: View | null, hostId: string, workspaceId: string) => void;

// New workspace items have no navigation handle. This screen only reveals the
// already-created workspace. Reloading it can never create a second workspace.
function OpenWorkspace({
  params,
  navigation,
  theme,
  layout,
  host,
  onOpened,
}: PluginScreenProps & { onOpened: OnOpened }) {
  const id = params.workspaceId;
  const anchor = useRef<View>(null);
  const workspace = useWorkspaceLayout(id);
  const ready = useWorkspaceLayout(id, (state) => state.panes.length > 0);
  const attempted = useRef(false);
  const [failed, setFailed] = useState(false);
  const open = useCallback(() => {
    if (!navigation) return;
    attempted.current = true;
    if (ready && !layout.compact) {
      try {
        showExplorer(workspace);
      } catch (error) {
        console.warn("Cannot open Explorer", String(error));
      }
    }
    const view = anchor.current;
    try {
      navigation.openWorkspace({ workspaceId: id });
    } catch {
      setFailed(true);
      return;
    }
    onOpened(view, host.id, id);
  }, [id, host.id, navigation, workspace, ready, layout.compact, onOpened]);

  useEffect(() => {
    if (!navigation || attempted.current || failed) return;
    // On web, navigating during the plugin screen's mount can silently do nothing.
    const timer = setTimeout(open, ready ? (Platform.OS === "web" ? 0 : 40) : 3500);
    return () => clearTimeout(timer);
  }, [navigation, open, ready, failed]);

  useEffect(() => {
    // openWorkspace returns void. Bound the wait even if the layout keeps changing.
    const timer = setTimeout(() => setFailed(true), 5000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <View
      ref={anchor}
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: theme.colors.surface0,
      }}
    >
      {!navigation || failed ? (
        <View style={{ alignItems: "center", gap: 12 }}>
          <Text style={{ color: theme.colors.foreground, fontSize: theme.fontSize?.base ?? 14 }}>
            工作区已创建，可从侧栏打开。
          </Text>
          {navigation && (
            <Pressable
              accessibilityRole="button"
              onPress={open}
              style={{ backgroundColor: theme.colors.accent, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8 }}
            >
              <Text style={{ color: theme.colors.accentForeground }}>重新打开工作区</Text>
            </Pressable>
          )}
        </View>
      ) : (
        <ActivityIndicator color={theme.colors.foregroundMuted} />
      )}
    </View>
  );
}

export default function contribute(client: PluginClientContext) {
  const draft = createDraftRequest();
  let cancel: (() => void) | undefined;
  function onCreated(hostId: string, workspaceId: string) {
    cancel?.();
    draft.request(hostId, workspaceId);
    client.openScreen({ screenId, params: { workspaceId } });
  }
  const onOpened: OnOpened = (view, hostId, id) => {
    if (Platform.OS === "web") {
      cancel?.();
      cancel = openAgentDraft(view, hostId, id, () => draft.take(hostId, id));
    } else if (draft.take(hostId, id)) {
      void Linking.openURL(nativeDraftUrl(hostId, id)).catch(() =>
        console.warn("Cannot open the Agent draft on this device"),
      );
    }
  };
  const screen = client.addScreen({
    id: screenId,
    title: "打开工作区",
    Component: (props) => <OpenWorkspace key={props.params.workspaceId} {...props} onOpened={onOpened} />,
  });
  const button = client.addNewWorkspaceItem({
    id: "create-empty-workspace",
    Component: (props) => <CreateButton {...props} onCreated={onCreated} />,
  });
  return () => {
    cancel?.();
    button();
    screen();
  };
}
