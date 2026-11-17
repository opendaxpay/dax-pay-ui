<script lang="ts" setup>
  import type { NotifyNotice, NotifyNoticeReadDetail, NotifyNoticeReadStat } from '#/api/system/notify/notice.api';

  import { ref, watch } from 'vue';

  import { $t } from '@vben/locales';
  import { formatDateTime } from '@vben/utils';

  import { NotifyNoticeApi } from '#/api/system/notify/notice.api';

  const props = defineProps<{
    /** 公告(提供 id 与标题) */
    notice: NotifyNotice | null;
  }>();

  const open = defineModel<boolean>('open', { default: false });

  // 回执统计
  const stat = ref<NotifyNoticeReadStat>({});

  // 明细筛选(all全部/read已读/unread未读/ignored忽略)
  const readState = ref<'all' | 'ignored' | 'read' | 'unread'>('all');

  // 筛选选项
  const stateOptions = [
    { label: $t('system.notify.all'), value: 'all' },
    { label: $t('system.notify.read'), value: 'read' },
    { label: $t('system.notify.unread'), value: 'unread' },
    { label: $t('system.notify.ignored'), value: 'ignored' },
  ];

  // 端编码映射(开源版仅运营/商户两端)
  const clientCodeText: Record<string, string> = {
    admin: 'system.notify.clientAdmin',
    merchant: 'system.notify.clientMerchant',
  };

  // 明细表格
  const loading = ref(false);
  const tableData = ref<NotifyNoticeReadDetail[]>([]);
  const pageConfig = ref({
    currentPage: 1,
    pageSize: 10,
    total: 0,
  });

  // 抽屉打开时加载统计与明细
  watch(
    () => open.value,
    (val) => {
      if (val) {
        readState.value = 'all';
        pageConfig.value.currentPage = 1;
        loadStat();
        loadPage();
      }
    },
  );

  /**
   * 端编码转文案(未知编码透传原值)
   */
  function clientCodeLabel(code?: string) {
    if (!code) {
      return '-';
    }
    const key = clientCodeText[code.toLowerCase()];
    return key ? $t(key) : code;
  }

  /**
   * 查询已读回执统计
   */
  function loadStat() {
    const noticeId = props.notice?.id;
    if (!noticeId) {
      stat.value = {};
      return;
    }
    NotifyNoticeApi.readStat(noticeId).then(({ data }) => {
      stat.value = data || {};
    });
  }

  /**
   * 查询已读回执明细
   */
  function loadPage() {
    const noticeId = props.notice?.id;
    if (!noticeId) {
      tableData.value = [];
      pageConfig.value.total = 0;
      return;
    }
    loading.value = true;
    NotifyNoticeApi.readPage({
      id: noticeId,
      readState: readState.value === 'all' ? undefined : readState.value,
      current: pageConfig.value.currentPage,
      size: pageConfig.value.pageSize,
    })
      .then(({ data }) => {
        tableData.value = data?.records || [];
        pageConfig.value.total = Number(data?.total) || 0;
      })
      .finally(() => {
        loading.value = false;
      });
  }

  /**
   * 切换筛选(重置到第一页)
   */
  function handleReadStateChange() {
    pageConfig.value.currentPage = 1;
    loadPage();
  }

  /**
   * 分页变化
   */
  function handlePageChange({ currentPage, pageSize }: any) {
    pageConfig.value.currentPage = currentPage;
    pageConfig.value.pageSize = pageSize;
    loadPage();
  }
</script>

<template>
  <a-drawer
    v-model:open="open"
    :title="$t('system.notify.readStatTitle', { title: props.notice?.title || '' })"
    :default-size="720"
    resizable
    :destroy-on-hidden="true"
  >
    <!-- 根元素内部第一层: 统计口径说明 -->
    <div class="mb-4">
      <a-alert type="info" show-icon :message="$t('system.notify.readStatTip')" />
    </div>
    <!-- 回执统计: 应读/已读/忽略/未读四格 -->
    <div class="mb-4">
      <a-descriptions :column="4" bordered size="small">
        <a-descriptions-item :label="$t('system.notify.readStatExpect')">
          {{ stat.expectCount ?? 0 }}
        </a-descriptions-item>
        <a-descriptions-item :label="$t('system.notify.read')">
          {{ stat.readCount ?? 0 }}
        </a-descriptions-item>
        <a-descriptions-item :label="$t('system.notify.ignored')">
          {{ stat.ignoredCount ?? 0 }}
        </a-descriptions-item>
        <a-descriptions-item :label="$t('system.notify.unread')">
          {{ stat.unreadCount ?? 0 }}
        </a-descriptions-item>
      </a-descriptions>
    </div>
    <!-- 明细筛选 -->
    <div class="mb-3">
      <a-radio-group v-model:value="readState" button-style="solid" @change="handleReadStateChange">
        <a-radio-button v-for="opt in stateOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</a-radio-button>
      </a-radio-group>
    </div>
    <!-- 明细分页表格 -->
    <vxe-table :row-config="{ keyField: 'userId' }" :data="tableData" :loading="loading">
      <!-- 用户名称 -->
      <vxe-column field="userName" :title="$t('system.notify.userNameField')" :min-width="140" show-overflow>
        <template #default="{ row }">{{ row.userName || '-' }}</template>
      </vxe-column>
      <!-- 账号 -->
      <vxe-column field="account" :title="$t('common.account')" :min-width="140" show-overflow>
        <template #default="{ row }">{{ row.account || '-' }}</template>
      </vxe-column>
      <!-- 接收端 -->
      <vxe-column field="clientCode" :title="$t('system.notify.clientField')" :min-width="90" align="center">
        <template #default="{ row }">{{ clientCodeLabel(row.clientCode) }}</template>
      </vxe-column>
      <!-- 阅读时间 -->
      <vxe-column field="readTime" :title="$t('system.notify.readTime')" :min-width="160">
        <template #default="{ row }">{{ formatDateTime(row.readTime) || '-' }}</template>
      </vxe-column>
      <!-- 是否忽略 -->
      <vxe-column field="isIgnored" :title="$t('system.notify.isIgnored')" :min-width="90" align="center">
        <template #default="{ row }">
          <a-tag v-if="row.isIgnored" color="orange">{{ $t('common.yes') }}</a-tag>
          <span v-else>{{ $t('common.no') }}</span>
        </template>
      </vxe-column>
    </vxe-table>
    <vxe-pager
      size="medium"
      :loading="loading"
      :current-page="pageConfig.currentPage"
      :page-size="pageConfig.pageSize"
      :total="Number(pageConfig.total)"
      @page-change="handlePageChange"
    />
  </a-drawer>
</template>
