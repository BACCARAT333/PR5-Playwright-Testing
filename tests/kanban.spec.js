const { test, expect } = require('@playwright/test');

const statuses = ['todo', 'in-progress', 'done'];
const columnCards = (page, status) => page.getByTestId(`cards-${status}`).getByTestId('card');
const cardByTitle = (page, title) => page.getByTestId('card').filter({ has: page.getByTestId('card-title').and(page.getByText(title, { exact: true })) });

async function addCard(page, title, description = '', priority = 'medium') {
  await page.getByTestId('add-card-btn').click();
  await expect(page.getByTestId('card-dialog')).toBeVisible();
  await page.getByTestId('card-title-input').fill(title);
  await page.getByTestId('card-description-input').fill(description);
  await page.getByTestId('card-priority-input').selectOption(priority);
  await page.getByTestId('save-btn').click();
  await expect(page.getByTestId('card-dialog')).not.toBeVisible();
}

async function expectCounts(page, counts) {
  for (const [i, status] of statuses.entries()) {
    await expect(page.getByTestId(`count-${status}`)).toHaveText(String(counts[i]));
  }
}

test.beforeEach(async ({ page }) => {
  // Playwright creates a fresh browser context for each test, with empty localStorage.
  await page.goto('/');
});

test('01. Страница отображает три колонки', async ({ page }) => {
  await expect(page.getByRole('heading', { name: 'Канбан-доска', exact: true })).toBeVisible();
  for (const status of statuses) await expect(page.getByTestId(`column-${status}`)).toBeVisible();
});

test('02. Пустая доска: счётчики 0, пустые состояния видны', async ({ page }) => {
  for (const status of statuses) await expect(page.getByTestId(`empty-${status}`)).toBeVisible();
  await expectCounts(page, [0, 0, 0]);
  await expect(page.getByTestId('card')).toHaveCount(0);
});

test('03. Создание карточки с заголовком, описанием и приоритетом', async ({ page }) => {
  await addCard(page, 'Написать тесты', 'E2E', 'high');
  const card = columnCards(page, 'todo');
  await expect(card).toHaveCount(1);
  await expect(card.getByTestId('card-title')).toHaveText('Написать тесты');
  await expect(card.getByTestId('card-description')).toHaveText('E2E');
  await expect(card.getByTestId('card-priority')).toHaveText('Высокий');
  await expectCounts(page, [1, 0, 0]);
});

test('04. Валидация: пустой заголовок не создаёт карточку', async ({ page }) => {
  await page.getByTestId('add-card-btn').click();
  // Whitespace passes HTML required but is rejected by the application's trim validation.
  await page.getByTestId('card-title-input').fill(' ');
  await page.getByTestId('card-description-input').fill('Описание');
  await page.getByTestId('save-btn').click();
  await expect(page.getByTestId('card-error')).toBeVisible();
  await expect(page.getByTestId('card-error')).toContainText('Заголовок обязателен');
  await expect(page.getByTestId('card')).toHaveCount(0);
  await expect(page.getByTestId('card-dialog')).toBeVisible();
});

test('05. Отмена не создаёт карточку', async ({ page }) => {
  await page.getByTestId('add-card-btn').click();
  await page.getByTestId('card-title-input').fill('Черновик');
  await page.getByTestId('cancel-btn').click();
  await expect(page.getByTestId('card-dialog')).not.toBeVisible();
  await expect(page.getByTestId('card')).toHaveCount(0);
  await page.getByTestId('add-card-btn').click();
  await expect(page.getByTestId('card-title-input')).toHaveValue('');
});

test('06. Редактирование карточки', async ({ page }) => {
  await addCard(page, 'Старый заголовок', '', 'low');
  await cardByTitle(page, 'Старый заголовок').getByTestId('edit-card').click();
  await expect(page.getByTestId('card-dialog')).toBeVisible();
  await expect(page.getByTestId('card-title-input')).toHaveValue('Старый заголовок');
  await page.getByTestId('card-title-input').fill('Новый заголовок');
  await page.getByTestId('card-priority-input').selectOption('high');
  await page.getByTestId('save-btn').click();
  await expect(page.getByTestId('card-dialog')).not.toBeVisible();
  await expect(page.getByTestId('card')).toHaveCount(1);
  await expect(page.getByTestId('card-title')).toHaveText('Новый заголовок');
  await expect(page.getByTestId('card-priority')).toHaveText('Высокий');
});

test('07. Удаление карточки', async ({ page }) => {
  await addCard(page, 'Первая');
  await addCard(page, 'Вторая');
  await cardByTitle(page, 'Первая').getByTestId('delete-card').click();
  await expect(columnCards(page, 'todo')).toHaveCount(1);
  await expect(columnCards(page, 'todo').getByTestId('card-title')).toHaveText('Вторая');
  await expectCounts(page, [1, 0, 0]);
});

test('08. Кнопка Очистить всё', async ({ page }) => {
  await addCard(page, 'Первая');
  await addCard(page, 'Вторая');
  await cardByTitle(page, 'Первая').getByTestId('move-next').click();
  await expectCounts(page, [1, 1, 0]);
  await page.getByTestId('clear-all').click();
  await expect(page.getByTestId('card')).toHaveCount(0);
  await expectCounts(page, [0, 0, 0]);
  for (const status of statuses) await expect(page.getByTestId(`empty-${status}`)).toBeVisible();
});

test('09. Кнопка → двигает карточку вперёд', async ({ page }) => {
  await addCard(page, 'Задача');
  await columnCards(page, 'todo').getByTestId('move-next').click();
  await expect(columnCards(page, 'todo')).toHaveCount(0);
  await expect(columnCards(page, 'in-progress').getByTestId('card-title')).toHaveText('Задача');
  await expectCounts(page, [0, 1, 0]);
});

test('10. Кнопка ← двигает карточку назад', async ({ page }) => {
  await addCard(page, 'Задача');
  await columnCards(page, 'todo').getByTestId('move-next').click();
  await columnCards(page, 'in-progress').getByTestId('move-next').click();
  await expect(columnCards(page, 'done')).toHaveCount(1);
  await columnCards(page, 'done').getByTestId('move-prev').click();
  await expect(columnCards(page, 'in-progress').getByTestId('card-title')).toHaveText('Задача');
  await expect(columnCards(page, 'done')).toHaveCount(0);
  await expectCounts(page, [0, 1, 0]);
});

test('11. На границах колонок кнопки перемещения скрыты', async ({ page }) => {
  await addCard(page, 'Задача');
  const todo = columnCards(page, 'todo');
  const progress = columnCards(page, 'in-progress');
  const done = columnCards(page, 'done');
  await expect(todo.getByTestId('move-prev')).toHaveCount(0);
  await expect(todo.getByTestId('move-next')).toBeVisible();
  await todo.getByTestId('move-next').click();
  await expect(progress.getByTestId('move-prev')).toBeVisible();
  await expect(progress.getByTestId('move-next')).toBeVisible();
  await progress.getByTestId('move-next').click();
  await expect(done.getByTestId('move-next')).toHaveCount(0);
  await expect(done.getByTestId('move-prev')).toBeVisible();
});

test('12. Поиск по заголовку и описанию', async ({ page }) => {
  await addCard(page, 'Купить хлеб', 'Продукты');
  await addCard(page, 'Написать отчёт', 'Для работы');
  await addCard(page, 'Позвонить маме');
  const search = page.getByTestId('search');
  await search.fill('хлеб');
  await expect(page.getByTestId('card')).toHaveCount(1);
  await expect(page.getByTestId('card-title')).toHaveText('Купить хлеб');
  await search.fill('');
  await search.fill('работы');
  await expect(page.getByTestId('card')).toHaveCount(1);
  await expect(page.getByTestId('card-title')).toHaveText('Написать отчёт');
  await search.fill('');
  await expect(page.getByTestId('card')).toHaveCount(3);
});

test('13. Фильтр по приоритету', async ({ page }) => {
  await addCard(page, 'Срочная', '', 'high');
  await addCard(page, 'Обычная', '', 'medium');
  await addCard(page, 'Несрочная', '', 'low');
  const filter = page.getByTestId('filter-priority');
  await filter.selectOption('high');
  await expect(columnCards(page, 'todo')).toHaveCount(1);
  await expect(columnCards(page, 'todo').getByTestId('card-priority')).toHaveText('Высокий');
  await filter.selectOption('');
  await expect(columnCards(page, 'todo')).toHaveCount(3);
});
