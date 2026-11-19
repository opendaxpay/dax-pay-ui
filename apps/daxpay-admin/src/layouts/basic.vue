<script lang="ts" setup>
  import type { NotificationItem } from '@vben/layouts';

  import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
  import { useRouter } from 'vue-router';

  import { useWatermark } from '@vben/hooks';
  import { IconifyIcon } from '@vben/icons';
  import { BasicLayout, Notification } from '@vben/layouts';
  import { $t } from '@vben/locales';
  import { preferences } from '@vben/preferences';
  import { useAccessStore, useUserStore } from '@vben/stores';
  import { formatDateTime } from '@vben/utils';

  import { AiAssistantDrawer } from '#/components/ai-assistant';
  import { LoginExpiredModal } from '#/components/login-expired-modal';
  import { NotifyDetailModal } from '#/components/notify';
  import { TimezonePicker } from '#/components/timezone';
  import { useMessage } from '#/hooks/useMessage';
  import { usePermission } from '#/hooks/usePermission';
  import { HOME_PATH } from '#/router/routes';
  import { useAuthStore } from '#/store';
  import { useAiStore } from '#/store/ai';
  import { useNotifyStore } from '#/store/notify';
  import LoginForm from '#/views/_core/authentication/login.vue';
  import { LockScreen, UserDropdown } from '#/widgets/user-dropdown';

  const notifyStore = useNotifyStore();
  const aiStore = useAiStore();
  const { message } = useMessage();
  const { hasPermission } = usePermission();

  // AI 助手抽屉开关
  const aiAssistantOpen = ref(false);

  // 铃铛"查看正文"弹窗(正文由组件内请求完整详情)
  const detailOpen = ref(false);
  const viewTarget = ref<null | { id: string; type: string }>(null);

  // 通知项(公告 + 个人消息), 适配铃铛组件结构
  const notifications = computed<NotificationItem[]>(() =>
    notifyStore.list.map((item) => ({
      bizCount: item.bizCount,
      date: formatDateTime(item.createTime),
      id: item.id!,
      isRead: item.isRead,
      level: item.level ?? item.severity,
      link: item.link,
      message: item.message ?? '',
      severity: item.severity,
      title: item.title ?? '',
      type: item.type,
    })),
  );

  const router = useRouter();
  const userStore = useUserStore();
  const authStore = useAuthStore();
  const accessStore = useAccessStore();
  const { destroyWatermark, updateWatermark } = useWatermark();

  // 登录后拉取通知并建立 SSE 实时连接
  onMounted(() => {
    notifyStore.refresh().catch(() => {});
    notifyStore.connectSSE();
    // AI 助手入口需总开关启用且配置完整; 仅对拥有权限的账号查询, 避免无权限账号产生 403 请求
    if (hasPermission('plugin:ai:view')) {
      aiStore.loadStatus();
    }
  });

  // 离开布局断开 SSE
  onUnmounted(() => {
    notifyStore.disconnectSSE();
  });

  function handleLogoClick() {
    // 直接跳首页常量，避免经 "/" 的 redirect 受 preferences 缓存污染
    router.push(HOME_PATH);
  }

  // 铃铛"查看全部" → 通知中心
  function handleViewAll() {
    router.push('/notify/center');
  }

  async function handleLogout() {
    await authStore.logout(false);
  }

  // 根据id查原始通知项(取type)
  function findBrief(id: number | string) {
    return notifyStore.list.find((item) => item.id === id);
  }

  function markRead(id: number | string) {
    const brief = findBrief(id);
    if (brief?.type && brief.id) {
      notifyStore.markRead(brief.type, brief.id);
      message.success($t('system.notify.markReadSuccess'));
    }
  }

  // 点击铃铛通知项查看正文(查看即标记已读)
  function handleView(item: NotificationItem) {
    if (!item.type || !item.id) return;
    viewTarget.value = { id: String(item.id), type: item.type };
    detailOpen.value = true;
    if (!item.isRead) {
      notifyStore.markRead(item.type, String(item.id));
    }
  }

  function remove(id: number | string) {
    const brief = findBrief(id);
    if (brief?.type && brief.id) {
      notifyStore.ignore(brief.type, brief.id);
    }
  }

  function handleMakeAll() {
    notifyStore.markAllRead();
    message.success($t('system.notify.readAllSuccess'));
  }

  /**
   * 打开 AI 助手抽屉
   */
  function handleOpenAiAssistant() {
    aiAssistantOpen.value = true;
  }
  watch(
    () => ({
      enable: preferences.app.watermark,
      content: preferences.app.watermarkContent,
    }),
    async ({ enable, content }) => {
      if (enable) {
        await updateWatermark({
          content: content || `${userStore.userInfo?.account} - ${userStore.userInfo?.name}`,
        });
      } else {
        destroyWatermark();
      }
    },
    {
      immediate: true,
    },
  );
</script>

<template>
  <BasicLayout @click-logo="handleLogoClick" @clear-preferences-and-logout="handleLogout">
    <template #user-dropdown>
      <UserDropdown :text="userStore.userInfo?.name" @logout="handleLogout" />
    </template>
    <template #timezone>
      <TimezonePicker />
    </template>
    <template #header-right-45>
      <span v-if="aiStore.available && hasPermission('plugin:ai:view')" class="mr-1">
        <!-- 国际化：AI 助手标题(入口悬浮提示) -->
        <a-tooltip :title="$t('components.ai-assistant.title')">
          <a-button type="text" :aria-label="$t('components.ai-assistant.title')" @click="handleOpenAiAssistant()">
            <IconifyIcon icon="ant-design:robot-outlined" class="text-lg" />
          </a-button>
        </a-tooltip>
      </span>
    </template>
    <template #notification>
      <Notification
        :count="notifyStore.unreadCount"
        :notifications="notifications"
        @read="(item) => item.id && markRead(item.id)"
        @remove="(item) => item.id && remove(item.id)"
        @make-all="handleMakeAll"
        @view="handleView"
        @view-all="handleViewAll"
      />
    </template>
    <template #extra>
      <LoginExpiredModal v-model:open="accessStore.loginExpired" :text="userStore.userInfo?.name">
        <LoginForm />
      </LoginExpiredModal>
    </template>
    <template #lock-screen>
      <LockScreen :text="userStore.userInfo?.name" @to-login="handleLogout" />
    </template>
  </BasicLayout>
  <!-- 铃铛通知正文查看弹窗(与通知中心列表页共用同一详情组件) -->
  <NotifyDetailModal v-model:open="detailOpen" :target="viewTarget" />
  <AiAssistantDrawer v-model:open="aiAssistantOpen" />
</template>
