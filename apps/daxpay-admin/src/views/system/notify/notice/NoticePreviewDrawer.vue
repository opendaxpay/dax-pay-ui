<script lang="ts" setup>
  import type { NotifyNotice } from '#/api/system/notify/notice.api';

  import { ref, watch } from 'vue';

  import { $t } from '@vben/locales';
  import { formatDateTime } from '@vben/utils';

  import { NoticeDetailContent } from '@daxpay/ui-biz/components/notice';
  import { sanitizeHtml } from '@daxpay/ui-biz/utils/sanitize-html';
  import { MdPreview } from 'md-editor-v3';

  import { NotifyNoticeApi } from '#/api/system/notify/notice.api';

  import 'md-editor-v3/lib/style.css';
  import 'md-editor-v3/lib/preview.css';

  defineOptions({ name: 'NoticePreviewDrawer' });

  const props = withDefaults(
    defineProps<{
      /** 是否可编辑(由列表页按权限传入) */
      canEdit?: boolean;
      /** 是否可看已读回执(由列表页按权限与状态传入) */
      canReadStat?: boolean;
      /** 公告ID */
      noticeId?: string;
    }>(),
    {
      noticeId: undefined,
      canEdit: false,
      canReadStat: false,
    },
  );

  const emit = defineEmits<{
    /** 去编辑 */
    edit: [id: string];
    /** 查看已读回执 */
    readStat: [notice: NotifyNotice];
    /** 关闭/打开 */
    'update:open': [value: boolean];
  }>();

  const open = defineModel<boolean>('open', { default: false });

  const loading = ref(false);
  const detail = ref<NotifyNotice>();

  // 打开时从后端取最新详情, 避免列表缓存数据过期
  watch(
    () => open.value,
    (val) => {
      if (!val) {
        return;
      }
      detail.value = undefined;
      if (props.noticeId) {
        load(props.noticeId);
      }
    },
    { immediate: true },
  );

  /**
   * 拉取公告详情
   */
  function load(id: string) {
    loading.value = true;
    NotifyNoticeApi.findById(id)
      .then(({ data }) => {
        detail.value = data;
      })
      .finally(() => {
        loading.value = false;
      });
  }

  /**
   * 状态文案
   */
  function statusText(status?: string): string {
    const map: Record<string, string> = {
      draft: 'system.notify.statusDraft',
      published: 'system.notify.statusPublished',
      offline: 'system.notify.statusOffline',
    };
    const key = map[status ?? ''];
    return key ? $t(key) : '-';
  }

  /**
   * 状态标签颜色
   */
  function statusColor(status?: string): string {
    const map: Record<string, string> = {
      draft: 'orange',
      published: 'green',
      offline: 'default',
    };
    return map[status ?? ''] ?? 'default';
  }

  /**
   * 发布范围文案(后端枚举值 ALL/ADMIN/MERCHANT 大写, 空白视为全员)
   */
  function audienceText(audience?: string): string {
    const code = (audience ?? '').toUpperCase();
    if (code === 'ADMIN') {
      return $t('system.notify.audienceAdmin');
    }
    if (code === 'MERCHANT') {
      return $t('system.notify.audienceMerchant');
    }
    return $t('system.notify.audienceAll');
  }

  /**
   * 查看已读回执
   */
  function handleReadStat() {
    if (detail.value) {
      emit('readStat', detail.value);
    }
  }

  /**
   * 进入编辑
   */
  function handleEdit() {
    if (detail.value?.id) {
      emit('edit', detail.value.id);
    }
  }
</script>

<template>
  <a-drawer
    v-model:open="open"
    :title="detail?.title || $t('system.notify.noticeDetailTitle')"
    :default-size="800"
    resizable
    :destroy-on-hidden="true"
  >
    <a-spin :spinning="loading">
      <div v-if="detail">
        <!-- 未发布提示: 草稿/下线公告仅管理端可见 -->
        <div v-if="detail.status !== 'published'" class="mb-4">
          <a-alert
            type="warning"
            show-icon
            :message="
              detail.status === 'draft' ? $t('system.notify.noticeDraftTip') : $t('system.notify.noticeOfflineTip')
            "
          />
        </div>

        <!-- 正文: 与用户阅读面同一套元信息 + 分隔线 + 文章排版 -->
        <NoticeDetailContent
          type="notice"
          :severity="detail.severity"
          :is-top="detail.isTop"
          :create-time="detail.createTime"
          :min-height="220"
          :scrollable="false"
        >
          <MdPreview :model-value="detail.content ?? ''" :sanitize="sanitizeHtml" />
        </NoticeDetailContent>

        <!-- 管理字段: 与阅读正文分区, 不混排 -->
        <div class="mt-6">
          <div class="text-foreground mb-2 text-sm font-medium">{{ $t('system.notify.noticeSettings') }}</div>
          <a-descriptions :column="2" bordered size="small">
            <!-- 状态 -->
            <a-descriptions-item :label="$t('system.notify.status')">
              <a-tag :color="statusColor(detail.status)">{{ statusText(detail.status) }}</a-tag>
            </a-descriptions-item>
            <!-- 发布范围 -->
            <a-descriptions-item :label="$t('system.notify.audience')">{{
              audienceText(detail.audience)
            }}</a-descriptions-item>
            <!-- 生效时间 -->
            <a-descriptions-item :label="$t('system.notify.effectiveTime')">
              {{ formatDateTime(detail.effectiveTime) || $t('system.notify.instantEffective') }}
            </a-descriptions-item>
            <!-- 过期时间 -->
            <a-descriptions-item :label="$t('system.notify.expireTime')">
              {{ formatDateTime(detail.expireTime) || $t('system.notify.permanentValid') }}
            </a-descriptions-item>
            <!-- 最后修改 -->
            <a-descriptions-item :label="$t('system.notify.lastModified')">
              {{ formatDateTime(detail.lastModifiedTime) || '-' }}
            </a-descriptions-item>
          </a-descriptions>
        </div>
      </div>
      <a-empty v-else-if="!loading" />
    </a-spin>

    <!-- 管理动作: 固定在抽屉底部, 长公告滚到底也能直接操作 -->
    <template #footer>
      <a-space v-if="(canReadStat && detail?.status === 'published') || canEdit">
        <a-button v-if="canReadStat && detail?.status === 'published'" @click="handleReadStat">{{
          $t('system.notify.readStat')
        }}</a-button>
        <a-button v-if="canEdit" type="primary" @click="handleEdit">{{ $t('common.edit') }}</a-button>
      </a-space>
    </template>
  </a-drawer>
</template>
