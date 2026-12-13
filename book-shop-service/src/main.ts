import './style.css';
import type { Book } from '@dto/book';
import type { SearchResult } from '@dto/search-books';

const samples: Book[] = [
  {
    id: 'sample-harbour',
    title: 'The Harbour Bookshop',
    blurb:
      'A bookseller investigates a mysterious disappearance in a sleepy seaside village, helped by her loyal cat.',
    genre: 'Mystery',
    price: 8.99,
  },
  {
    id: 'sample-lighthouse',
    title: 'The Lighthouse Letters',
    blurb:
      'A woman returns to a windswept coast and discovers old letters that reveal a forgotten family romance.',
    genre: 'Romance',
    price: 9.49,
  },
  {
    id: 'sample-stars',
    title: 'Beyond the Quiet Stars',
    blurb:
      'A lonely spacecraft engineer finds friendship and hope on a journey to a distant planet.',
    genre: 'Science fiction',
    price: 12.99,
  },
  {
    id: 'sample-garden',
    title: 'Murder in the Rose Garden',
    blurb:
      'An amateur detective unravels a gentle village mystery among gardeners, tea and secrets.',
    genre: 'Mystery',
    price: 7.99,
  },
];

function element<T extends HTMLElement>(selector: string): T {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`Missing page element: ${selector}`);
  return found;
}

const searchForm = element<HTMLFormElement>('#search-form');
const bookForm = element<HTMLFormElement>('#book-form');
const searchStatus = element<HTMLElement>('#search-status');
const bookStatus = element<HTMLElement>('#book-status');
const results = element<HTMLElement>('#results');
const samplesButton = element<HTMLButtonElement>('#samples');

async function request(
  path: string,
  method: string,
  body: unknown,
): Promise<unknown> {
  const apiUrl = import.meta.env.VITE_API_URL;
  if (!apiUrl)
    throw new Error(
      'Set VITE_API_URL in .env.local and restart the dev server.',
    );
  const response = await fetch(`${apiUrl.replace(/\/+$/, '')}/${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof data === 'object' && data !== null && 'message' in data
        ? String(data.message)
        : response.statusText;
    throw new Error(`${response.status}: ${message}`);
  }
  return data;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Unexpected error';
}

function showResults(items: SearchResult[]) {
  results.replaceChildren();
  for (const book of items) {
    const card = document.createElement('article');
    const title = document.createElement('h3');
    title.textContent = book.title;
    const blurb = document.createElement('p');
    blurb.textContent = book.blurb;
    const detail = document.createElement('p');
    detail.className = 'detail';
    detail.textContent = `${book.genre} · £${book.price.toFixed(2)} · cosine distance ${book.score.toFixed(4)}`;
    card.append(title, blurb, detail);
    results.append(card);
  }
}

searchForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = new FormData(searchForm);
  const genre = String(form.get('genre') ?? '').trim();
  const maxPrice = String(form.get('maxPrice') ?? '');
  searchStatus.textContent = 'Searching…';
  results.replaceChildren();
  try {
    const data = (await request('search', 'POST', {
      query: String(form.get('query') ?? ''),
      ...(genre ? { genre } : {}),
      ...(maxPrice !== '' ? { maxPrice: Number(maxPrice) } : {}),
    })) as { results: SearchResult[] };
    showResults(data.results);
    searchStatus.textContent = data.results.length
      ? `${data.results.length} matching books`
      : 'No matches yet. Try another search or wait for indexing.';
  } catch (error) {
    searchStatus.textContent = errorMessage(error);
  }
});

bookForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = new FormData(bookForm);
  bookStatus.textContent = 'Adding book…';
  try {
    await request('books', 'PUT', {
      id: String(form.get('id') ?? ''),
      title: String(form.get('title') ?? ''),
      blurb: String(form.get('blurb') ?? ''),
      genre: String(form.get('genre') ?? ''),
      price: Number(form.get('price')),
    });
    bookStatus.textContent =
      'Book added. It may take a little time to appear in search.';
    bookForm.reset();
  } catch (error) {
    bookStatus.textContent = errorMessage(error);
  }
});

samplesButton.addEventListener('click', async () => {
  samplesButton.disabled = true;
  try {
    for (const [index, book] of samples.entries()) {
      bookStatus.textContent = `Adding sample ${index + 1} of ${samples.length}…`;
      await request('books', 'PUT', book);
    }
    bookStatus.textContent =
      'Sample books added. Wait for indexing before searching.';
  } catch (error) {
    bookStatus.textContent = `Sample import stopped: ${errorMessage(error)}. Previous books were saved; retry to overwrite them.`;
  } finally {
    samplesButton.disabled = false;
  }
});
