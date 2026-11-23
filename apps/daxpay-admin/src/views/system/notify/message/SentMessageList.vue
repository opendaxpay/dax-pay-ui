<script lang="ts" setup>
  import type { VxeTableInstance, VxeToolbarInstance } from 'vxe-table';

  import type { NotifyMessageRecipientRecord, NotifyMessageRecord } from '#/api/system/notify/message.api';

  import { computed, onMounted, reactive, ref } from 'vue';
  import { useRouter } from 'vue-router';

  import { $t } from '@vben/locales';
  import { formatDateTime } from '@vben/utils';

  import { NoticeDetailContent } from '@daxpay/ui-biz/components/notice';
  import { useActionColumnWidth } from '@daxpay/ui-biz/hooks/useActionColumnWidth';

  import { NotifyMessageApi } from '#/api/system/notify/message.api';
  import { BQuery, type QueryField } from '#/components/query';
  import { PermCodes } from '#/constants/perm-codes';
  import { useMessage } from '#/hooks/useMessage';
  import { usePermission } from '#/hooks/usePermission';

  import SentMessageSendDrawer from './SentMessageSendDrawer.vue';

  const router = useRouter();
  const { hasPermission } = usePermission();
  const { confirmAction } = useMessage();

  // 操作列宽度(按语言补偿: 多语言文案长度差异, 三个动作平铺)
  const actionColumnWidth = useActionColumnWidth(200);

  const loading = ref(false);

  const xTable = ref<VxeTableInstance>();
  const xToolbar = ref<VxeToolbarInstance>();

  // 查询条件
  const queryForm = ref<Record<string, any>>({});

  // 消息类型筛选项(空=全部)
  const bizTypeOptions = computed(() => [
    { label: $t('system.notify.message.bizTypeAll'), value: '' },
    { label: $t('system.notify.message.bizTypeManual'), value: 'manual' },
    { label: $t('system.notify.message.bizTypeSystem'), value: 'system' },
  ]);

  // 撤回状态筛选项(空=全部)
  const revokedOptions = computed(() => [
    { label: $t('system.notify.message.bizTypeAll'), value: '' },
    { label: $t('system.notify.message.normalState'), value: 'false' },
    { label: $t('system.notify.message.revoked'), value: 'true' },
  ]);

  // 查询字段配置(标题关键字 + 消息类型 + 撤回状态 + 发送人用户ID)
  const queryFields = computed<QueryField[]>(() => [
    {
      type: 'string',
      field: 'keyword',
      name: $t('system.notify.titleField'),
      placeholder: $t('system.notify.message.inputKeyword'),
    },
    {
      type: 'list',
      field: 'bizType',
      name: $t('system.notify.message.bizTypeField'),
      placeholder: $t('system.notify.message.bizTypeAll'),
      selectList: bizTypeOptions.value,
    },
    {
      type: 'list',
      field: 'revoked',
      name: $t('system.notify.message.revokeState'),
      placeholder: $t('system.notify.message.bizTypeAll'),
      selectList: revokedOptions.value,
    },
    {
      type: 'string',
      field: 'senderId',
      name: $t('system.notify.message.senderId'),
      placeholder: $t('system.notify.message.inputSenderId'),
    },
  ]);

  // 分页配置
  const pageConfig = ref({
    currentPage: 1,
    pageSize: 10,
    total: 0,
  });

  // 表格数据
  const tableData = ref<NotifyMessageRecord[]>([]);

  // 详情抽屉状态
  const detailModal = reactive({
    visible: false,
    record: {} as NotifyMessageRecord,
  });

  // 收件人抽屉状态(按批次号下钻)
  const recipientDrawer = reactive({
    visible: false,
    record: {} as NotifyMessageRecord,
  });

  // 收件人阅读状态筛选(all全部/read已读/unread未读)
  const recipientReadState = ref<'all' | 'read' | 'unread'>('all');

  // 收件人筛选选项
  const recipientReadStateOptions = computed(() => [
    { label: $t('system.notify.all'), value: 'all' },
    { label: $t('system.notify.read'), value: 'read' },
    { label: $t('system.notify.unread'), value: 'unread' },
  ]);

  // 收件人明细行(补合成行键供 vxe 行 key 使用, 同名账号跨端不冲突)
  type RecipientRow = NotifyMessageRecipientRecord & { rowKey: string };

  // 收件人明细表格状态
  const recipientLoading = ref(false);
  const recipientData = ref<RecipientRow[]>([]);
  const recipientPageConfig = ref({
    currentPage: 1,
    pageSize: 10,
    total: 0,
  });

  // 发送抽屉开关
  const sendDrawerVisible = ref(false);

  onMounted(() => {
    xTable.value?.connectToolbar(xToolbar.value as VxeToolbarInstance);
    queryPage();
  });

  /**
   * 查询分页数据
   */
  function queryPage() {
    loading.value = true;
    // 过滤空值, 避免空串传给后端
    const params: Record<string, any> = {};
    Object.entries(queryForm.value).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params[key] = value;
      }
    });
    NotifyMessageApi.page({
      current: pageConfig.value.currentPage,
      size: pageConfig.value.pageSize,
      ...params,
    })
      .then(({ data }) => {
        tableData.value = data?.records || [];
        pageConfig.value.total = Number(data?.total) || 0;
      })
      .finally(() => {
        loading.value = false;
      });
    return Promise.resolve();
  }

  /**
   * 重置查询
   */
  function resetQuery() {
    queryForm.value = {};
    pageConfig.value.currentPage = 1;
    queryPage();
  }

  /**
   * 查看详情
   */
  function handleView(row: NotifyMessageRecord) {
    detailModal.record = row;
    detailModal.visible = true;
  }

  /**
   * 跳转消息指向的站内路径
   */
  function handleLink(row: NotifyMessageRecord) {
    if (!row.link) {
      return;
    }
    router.push(row.link);
  }

  /**
   * 是否可撤回(仅手工发送且未撤回的批次)
   */
  function canRevoke(row: NotifyMessageRecord) {
    return row.bizType === 'manual' && !row.revoked;
  }

  /**
   * 撤回批次(整批对所有收件人隐藏, 危险操作二次确认)
   */
  function handleRevoke(row: NotifyMessageRecord) {
    if (!row.bizNo) {
      return;
    }
    confirmAction(
      {
        title: $t('system.notify.message.revokeConfirmTitle'),
        content: $t('system.notify.message.revokeConfirm'),
        okButtonProps: { danger: true },
      },
      () => NotifyMessageApi.revoke(row.bizNo!),
      { successKey: 'system.notify.message.revokeSuccess', onSuccess: queryPage },
    );
  }

  /**
   * 打开收件人明细抽屉(重置筛选与分页后加载)
   */
  function handleRecipient(row: NotifyMessageRecord) {
    recipientDrawer.record = row;
    recipientReadState.value = 'all';
    recipientPageConfig.value.currentPage = 1;
    recipientDrawer.visible = true;
    loadRecipientPage();
  }

  /**
   * 查询收件人明细
   */
  function loadRecipientPage() {
    const bizNo = recipientDrawer.record.bizNo;
    if (!bizNo) {
      recipientData.value = [];
      recipientPageConfig.value.total = 0;
      return;
    }
    recipientLoading.value = true;
    NotifyMessageApi.recipientPage({
      bizNo,
      readState: recipientReadState.value === 'all' ? undefined : recipientReadState.value,
      current: recipientPageConfig.value.currentPage,
      size: recipientPageConfig.value.pageSize,
    })
      .then(({ data }) => {
        recipientData.value = (data?.records || []).map((item) => ({
          ...item,
          rowKey: `${item.userId || ''}_${item.clientCode || ''}`,
        }));
        recipientPageConfig.value.total = Number(data?.total) || 0;
      })
      .finally(() => {
        recipientLoading.value = false;
      });
  }

  /**
   * 阅读状态筛选切换(回到第一页)
   */
  function handleRecipientReadStateChange() {
    recipientPageConfig.value.currentPage = 1;
    loadRecipientPage();
  }

  /**
   * 收件人明细分页变化
   */
  function handleRecipientPageChange({ currentPage, pageSize }: any) {
    recipientPageConfig.value.currentPage = currentPage;
    recipientPageConfig.value.pageSize = pageSize;
    loadRecipientPage();
  }

  /**
   * 端编码转展示文案(未知编码透传原值)
   */
  function clientCodeLabel(code?: string) {
    if (!code) {
      return '-';
    }
    const key = `system.notify.client${code.charAt(0).toUpperCase()}${code.slice(1).toLowerCase()}`;
    const label = $t(key);
    return label === key ? code : label;
  }

  /**
   * 分页变化
   */
  function handlePageChange({ currentPage, pageSize }: any) {
    pageConfig.value.currentPage = currentPage;
    pageConfig.value.pageSize = pageSize;
    queryPage();
  }
</script>

<template>
  <div class="m-3 list-page-compact rounded-lg bg-background p-3">
    <!-- 查询区 -->
    <a-card>
      <BQuery :fields="queryFields" :query-params="queryForm" @query="queryPage" @reset="resetQuery" />
    </a-card>

    <div class="mt-4">
      <a-card>
        <vxe-toolbar ref="xToolbar" custom refresh :refresh-options="{ queryMethod: queryPage }">
          <template #buttons>
            <a-space>
              <!-- 发送消息(定向投递给商户管理员或指定用户) -->
              <a-button
                v-if="hasPermission(PermCodes.System.NotifyMessage.MANAGE)"
                type="primary"
                @click="sendDrawerVisible = true"
                >{{ $t('system.notify.message.send') }}</a-button
              >
            </a-space>
          </template>
        </vxe-toolbar>
        <!-- 数据表格: 按发送批次聚合的台账 -->
        <vxe-table ref="xTable" :row-config="{ keyField: 'bizNo' }" :data="tableData" :loading="loading">
          <!-- 序号 -->
          <vxe-column type="seq" :title="$t('common.seq')" width="60" align="center" />
          <!-- 标题 -->
          <vxe-column field="title" :title="$t('system.notify.titleField')" :min-width="220" show-overflow />
          <!-- 消息类型 -->
          <vxe-column field="bizTypeDesc" :title="$t('system.notify.message.bizTypeField')" :min-width="110">
            <template #default="{ row }">
              {{ row.bizType === 'manual' ? $t('system.notify.message.bizTypeManual') : row.bizTypeDesc || '-' }}
            </template>
          </vxe-column>
          <!-- 级别 -->
          <vxe-column field="level" :title="$t('system.notify.message.levelField')" :min-width="90" align="center">
            <template #default="{ row }">
              <a-tag v-if="row.level === 'important'" color="red">{{ $t('system.notify.severityImportant') }}</a-tag>
              <a-tag v-else>{{ $t('system.notify.severityNormal') }}</a-tag>
            </template>
          </vxe-column>
          <!-- 撤回状态 -->
          <vxe-column field="revoked" :title="$t('system.notify.message.revokeState')" :min-width="100" align="center">
            <template #default="{ row }">
              <a-tag v-if="row.revoked" color="red">{{ $t('system.notify.message.revoked') }}</a-tag>
              <a-tag v-else>{{ $t('system.notify.message.normalState') }}</a-tag>
            </template>
          </vxe-column>
          <!-- 发送人 -->
          <vxe-column field="senderName" :title="$t('system.notify.message.senderName')" :min-width="120" show-overflow>
            <template #default="{ row }">
              {{ row.senderName || $t('system.notify.message.systemSender') }}
            </template>
          </vxe-column>
          <!-- 收件人数 -->
          <vxe-column
            field="recipientCount"
            :title="$t('system.notify.message.recipientCount')"
            :min-width="100"
            align="center"
          >
            <template #default="{ row }">{{ row.recipientCount ?? 0 }}</template>
          </vxe-column>
          <!-- 已读人数 -->
          <vxe-column field="readCount" :title="$t('system.notify.message.readCount')" :min-width="130" align="center">
            <template #default="{ row }">
              {{ $t('system.notify.message.readRatio', { read: row.readCount ?? 0, total: row.recipientCount ?? 0 }) }}
            </template>
          </vxe-column>
          <!-- 跳转路径 -->
          <vxe-column field="link" :title="$t('system.notify.message.linkField')" :min-width="160" show-overflow>
            <template #default="{ row }">
              <a-button v-if="row.link" type="link" size="small" @click="handleLink(row)">
                {{ row.link }}
              </a-button>
              <span v-else>-</span>
            </template>
          </vxe-column>
          <!-- 发送时间 -->
          <vxe-column
            field="createTime"
            :title="$t('system.notify.message.sendTime')"
            :min-width="160"
            formatter="formatDateTime"
          />
          <!-- 操作: 查看 / 收件人 / 撤回(仅手工未撤回批次) -->
          <vxe-column fixed="right" :width="actionColumnWidth" :show-overflow="false" :title="$t('common.operation')">
            <template #default="{ row }">
              <a-space :size="2">
                <template #separator>
                  <a-divider type="vertical" />
                </template>
                <!-- 查看 -->
                <a-button type="link" size="small" @click="handleView(row)">{{ $t('common.view') }}</a-button>
                <!-- 收件人 -->
                <a-button type="link" size="small" @click="handleRecipient(row)">
                  {{ $t('system.notify.message.recipient') }}
                </a-button>
                <!-- 撤回 -->
                <a-button v-if="canRevoke(row)" danger type="link" size="small" @click="handleRevoke(row)">
                  {{ $t('system.notify.message.revoke') }}
                </a-button>
              </a-space>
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
      </a-card>
    </div>

    <!-- 详情抽屉 -->
    <a-drawer
      v-model:open="detailModal.visible"
      :title="$t('system.notify.message.detailTitle')"
      :default-size="560"
      resizable
      :destroy-on-hidden="true"
    >
      <!-- 根元素内部第一层: 描述列表与正文分区 -->
      <div class="mb-4">
        <a-descriptions :column="1" bordered size="small">
          <!-- 标题 -->
          <a-descriptions-item :label="$t('system.notify.titleField')">
            {{ detailModal.record.title || '-' }}
          </a-descriptions-item>
          <!-- 消息类型 -->
          <a-descriptions-item :label="$t('system.notify.message.bizTypeField')">
            {{
              detailModal.record.bizType === 'manual'
                ? $t('system.notify.message.bizTypeManual')
                : detailModal.record.bizTypeDesc || '-'
            }}
          </a-descriptions-item>
          <!-- 级别 -->
          <a-descriptions-item :label="$t('system.notify.message.levelField')">
            <a-tag v-if="detailModal.record.level === 'important'" color="red">{{
              $t('system.notify.severityImportant')
            }}</a-tag>
            <a-tag v-else>{{ $t('system.notify.severityNormal') }}</a-tag>
          </a-descriptions-item>
          <!-- 撤回状态 -->
          <a-descriptions-item :label="$t('system.notify.message.revokeState')">
            <a-tag v-if="detailModal.record.revoked" color="red">
              {{ $t('system.notify.message.revoked') }}
            </a-tag>
            <a-tag v-else>{{ $t('system.notify.message.normalState') }}</a-tag>
          </a-descriptions-item>
          <!-- 发送人 -->
          <a-descriptions-item :label="$t('system.notify.message.senderName')">
            {{ detailModal.record.senderName || $t('system.notify.message.systemSender') }}
          </a-descriptions-item>
          <!-- 批次号 -->
          <a-descriptions-item :label="$t('system.notify.message.bizNoField')">
            {{ detailModal.record.bizNo || '-' }}
          </a-descriptions-item>
          <!-- 跳转路径 -->
          <a-descriptions-item :label="$t('system.notify.message.linkField')">
            {{ detailModal.record.link || '-' }}
          </a-descriptions-item>
          <!-- 收件人数 -->
          <a-descriptions-item :label="$t('system.notify.message.recipientCount')">
            {{ detailModal.record.recipientCount ?? 0 }}
          </a-descriptions-item>
          <!-- 已读人数 -->
          <a-descriptions-item :label="$t('system.notify.message.readCount')">
            {{ detailModal.record.readCount ?? 0 }}
          </a-descriptions-item>
          <!-- 发送时间 -->
          <a-descriptions-item :label="$t('system.notify.message.sendTime')">
            {{ formatDateTime(detailModal.record.createTime) || '-' }}
          </a-descriptions-item>
        </a-descriptions>
      </div>
      <!-- 正文: 保留换行展示, 与公告阅读态同一套文章排版(管理字段已在 descriptions 展示) -->
      <div class="message-content">
        <div class="message-content__title">{{ $t('system.notify.content') }}</div>
        <NoticeDetailContent :show-meta="false" :min-height="0">
          <div class="message-content__body">{{ detailModal.record.content || '-' }}</div>
        </NoticeDetailContent>
      </div>
    </a-drawer>

    <!-- 收件人明细抽屉: 按批次号下钻, 支持已读/未读筛选与分页 -->
    <a-drawer
      v-model:open="recipientDrawer.visible"
      :title="$t('system.notify.message.recipientDrawerTitle')"
      :default-size="720"
      resizable
      :destroy-on-hidden="true"
    >
      <!-- 批次标题: 让运营确认当前查的是哪条发送记录 -->
      <div class="mb-4">
        <a-descriptions :column="1" bordered size="small">
          <a-descriptions-item :label="$t('system.notify.titleField')">
            {{ recipientDrawer.record.title || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('system.notify.message.bizNoField')">
            {{ recipientDrawer.record.bizNo || '-' }}
          </a-descriptions-item>
        </a-descriptions>
      </div>
      <!-- 阅读状态筛选 -->
      <div class="mb-3">
        <a-radio-group v-model:value="recipientReadState" button-style="solid" @change="handleRecipientReadStateChange">
          <a-radio-button v-for="opt in recipientReadStateOptions" :key="opt.value" :value="opt.value">
            {{ opt.label }}
          </a-radio-button>
        </a-radio-group>
      </div>
      <!-- 收件人明细分页表格 -->
      <vxe-table :row-config="{ keyField: 'rowKey' }" :data="recipientData" :loading="recipientLoading">
        <!-- 姓名 -->
        <vxe-column field="userName" :title="$t('system.notify.message.userNameField')" :min-width="140" show-overflow>
          <template #default="{ row }">{{ row.userName || '-' }}</template>
        </vxe-column>
        <!-- 账号 -->
        <vxe-column field="username" :title="$t('system.notify.message.usernameField')" :min-width="140" show-overflow>
          <template #default="{ row }">{{ row.username || '-' }}</template>
        </vxe-column>
        <!-- 接收端 -->
        <vxe-column field="clientCode" :title="$t('system.notify.message.clientField')" :min-width="90" align="center">
          <template #default="{ row }">{{ clientCodeLabel(row.clientCode) }}</template>
        </vxe-column>
        <!-- 阅读状态 -->
        <vxe-column field="isRead" :title="$t('system.notify.readStatus')" :min-width="90" align="center">
          <template #default="{ row }">
            <a-tag v-if="row.isRead">{{ $t('system.notify.read') }}</a-tag>
            <a-tag v-else color="processing">{{ $t('system.notify.unread') }}</a-tag>
          </template>
        </vxe-column>
        <!-- 阅读时间 -->
        <vxe-column field="readTime" :title="$t('system.notify.readTime')" :min-width="160">
          <template #default="{ row }">{{ formatDateTime(row.readTime) || '-' }}</template>
        </vxe-column>
      </vxe-table>
      <vxe-pager
        size="medium"
        :loading="recipientLoading"
        :current-page="recipientPageConfig.currentPage"
        :page-size="recipientPageConfig.pageSize"
        :total="Number(recipientPageConfig.total)"
        @page-change="handleRecipientPageChange"
      />
    </a-drawer>

    <!-- 发送抽屉 -->
    <SentMessageSendDrawer v-model:open="sendDrawerVisible" @success="queryPage" />
  </div>
</template>

<style scoped>
  .message-content__title {
    margin-bottom: 8px;
    font-size: 14px;
    font-weight: 500;
  }

  .message-content__body {
    padding: 12px;
    font-size: 13px;
    line-height: 1.7;
    word-break: break-all;
    white-space: pre-wrap;
    background: hsl(var(--muted) / 40%);
    border-radius: 8px;
  }
</style>
