const links = new Map([...document.querySelectorAll<HTMLElement>('[data-section]')].map(link => [link.dataset.section!, link]))
const headings = [...links.keys()].map(id => document.getElementById(id)!)

function markCurrent() {
  const reached = headings.filter(heading => heading.getBoundingClientRect().top < innerHeight * 0.3).at(-1)
  for (const [id, link] of links) {
    if (id === reached?.id) link.setAttribute('aria-current', 'location')
    else link.removeAttribute('aria-current')
  }
}

addEventListener('scroll', markCurrent, { passive: true })
markCurrent()
