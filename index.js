import { noteousVersion, termsVersion } from './noteousParams.js'
import { orblendEngine } from './orblendEngine.js'
import { syncSmartInputRenderScroll } from './modules/orblend-engine/smart-input-resize.js'
import { listenForInstallPrompt, startSmartInfoHandler } from './modules/orblend-engine/smart-info-handler.js'
import * as storage from './modules/storage-service.js'
import { enableOverlayDismiss } from './modules/overlay-dismiss.js'
import { getDateString, sortNotesByDynamicScore } from './modules/note-helpers.js'

// Exposições Globais (Window)
window.renderNote = renderNote
listenForInstallPrompt()

async function serviceWorkerRegister() {
    if (noteousSettings) {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('sw.js')
      }
    }
}

// ELEMENTOS /////////////////////////////////////
let body = document.querySelector('body')

let noteousVersionLabel = document.querySelector('#noteous-version-label')

//WRITE-SECTION
let writeSection = document.querySelector('#section-write')
let writePanel = document.querySelector('#write-panel')

let priorityButton = document.querySelector('#priority-button')

let writeLabel = document.querySelector('#write-label')
let writeInput = document.querySelector('#write-input')
let writeInputArea = document.querySelector('#write-input-area')
let writeInputWrapper = document.querySelector('#write-input-wrapper')
let writeInputRender = document.querySelector('#write-input-render')
let writeButtonsContainer = document.querySelector('#write-buttons-container')
let writeButtonAdd = document.querySelector('#write-button-add')
let writeButtonDismiss = document.querySelector('#write-button-dismiss')

let orbsListContainer = document.querySelector('#orbs-list-container')
let orbsList = document.querySelector('#orbs-list')
let orbsListLabel = document.querySelector('#orbs-list-label')
let orbPanel = document.querySelector('#orb-panel')
let orbInfo = document.querySelector('#orb-panel')
let orbInfoLabel = document.querySelector('#orb-panel-label')
let orbInfoCount = document.querySelector('#orb-panel-count')

function updateOrbsLabelVisibility() {
  orbsListLabel.classList.toggle('hidden-element', window.innerWidth <= 500)
}
window.addEventListener('resize', updateOrbsLabelVisibility)
updateOrbsLabelVisibility()

//READ-SECTION
let readSection = document.querySelector('#section-read')
let readHeader = document.querySelector('#read-header')
let readPanel = document.querySelector('#read-panel')

let readOptions = document.querySelector('#read-options')
let readOptionsLabel = document.querySelector('#read-options-label')
let readOptionsButtonsContainer = document.querySelector('#read-options-buttons-container')
let readOptionsSearchInput = document.querySelector('#read-options-search-input')
let readOptionsMenu = document.querySelector('#read-options-menu')
let readOptionsToggleButton = document.querySelector('#read-options-toggle')
let readOptionsSort = document.querySelector('#read-options-sort')
let readOptionsSortActionButton = document.querySelector('#read-options-sort-action')
let readOptionsOrientationButton = document.querySelector('#read-options-orientation')

let readNotesContainer = document.querySelector('#read-notes-container')
const selectedListContainer = document.createElement('div')
selectedListContainer.id = 'selected-list-container'
const priorityPillsContainer = document.createElement('div')
priorityPillsContainer.className = 'priority-pills-container'
let highlightedNote = null

//noteous preview 1.7.1: Cria listas de prioridade para depois adicioná-las ao readNotesContainer caso haja notas
let readNotesListSolid = document.createElement('div')
readNotesListSolid.id = 'read-notes-list-solid'
readNotesListSolid.classList.add('read-notes-priority-container')
let readNotesListDouble = document.createElement('div')
readNotesListDouble.id = 'read-notes-list-double'
readNotesListDouble.classList.add('read-notes-priority-container')
let readNotesListDotted = document.createElement('div')
readNotesListDotted.id = 'read-notes-list-dotted'
readNotesListDotted.classList.add('read-notes-priority-container')

// noteous preview 1.8: Personalização de Listas de Prioridade 
// Objeto usado em renderNote para retornar a variável conforme a chamada ao construir a lista
// noteous preview 2.5: Ordenação Dinâmica. Em vez de listas de prioridade, as notas aparecem em uma única grade
let readNotesListDynamic = document.createElement('div')
readNotesListDynamic.id = 'read-notes-list-dynamic'
readNotesListDynamic.classList.add('read-notes-dynamic-grid')

const readNotesLists = {
  solid: readNotesListSolid,
  double: readNotesListDouble,
  dotted: readNotesListDotted,
  dynamic: readNotesListDynamic
}

function isDynamicSort() {
  return noteousSettings.sort.action == 'dynamic'
}

function setDynamicNoteSize(noteContainer, note) {
  if (!isDynamicSort()) {
    return
  }

  const textLength = note.text?.length ?? 0
  const height = Math.min(360, Math.max(190, 170 + Math.ceil(textLength / 90) * 28))
  noteContainer.style.setProperty('--dynamic-note-height', `${height}px`)
}

let pendingPriorityListsOrbAnimation = null
let priorityListsOrbAnimationFrame = null
const loadSequenceDurations = {
  writePanel: 200,
  orbButtons: 100,
  orbButtonStagger: 90,
  orbPanel: 200
}
const doneNoteFlightDuration = 500
let hasPendingInitialLoadSequence = false

function waitForAnimationEnd(element, fallbackDuration) {
  return new Promise(resolve => {
    if (element == null) {
      resolve()
      return
    }

    let hasResolved = false

    const finish = () => {
      if (hasResolved) {
        return
      }

      hasResolved = true
      element.removeEventListener('animationend', onAnimationEnd)
      clearTimeout(fallbackTimeoutId)
      resolve()
    }

    const onAnimationEnd = (event) => {
      if (event.target === element) {
        finish()
      }
    }

    const fallbackTimeoutId = setTimeout(finish, fallbackDuration)
    element.addEventListener('animationend', onAnimationEnd)
  })
}

function prepareInitialLoadSequence() {
  if (!writePanel || !orbsListContainer || !readSection) {
    return
  }

  hasPendingInitialLoadSequence = true
  writePanel.classList.add('load-stage-hidden')
  orbsListContainer.classList.add('load-stage-hidden')
  readSection.classList.add('load-stage-hidden')
}

async function playWritePanelLoadSequence() {
  if (!writePanel || !writePanel.classList.contains('load-stage-hidden')) {
    return
  }

  const animationEnded = waitForAnimationEnd(writePanel, loadSequenceDurations.writePanel)

  requestAnimationFrame(() => {
    writePanel.classList.remove('load-stage-hidden')
    writePanel.classList.add('write-panel-load-enter')
  })

  await animationEnded
  writePanel.classList.remove('write-panel-load-enter')
}

async function playOrbButtonsLoadSequence() {
  if (!orbsListContainer) {
    return
  }

  const visibleOrbButtons = Array.from(orbsList.querySelectorAll('.orb-button')).filter(orbButton => {
    return !orbButton.classList.contains('hidden-element')
  })

  requestAnimationFrame(() => {
    orbsListContainer.classList.remove('load-stage-hidden')
  })

  if (visibleOrbButtons.length == 0) {
    return
  }

  const lastOrbButton = visibleOrbButtons[visibleOrbButtons.length - 1]
  const animationEnded = waitForAnimationEnd(
    lastOrbButton,
    loadSequenceDurations.orbButtons + ((visibleOrbButtons.length - 1) * loadSequenceDurations.orbButtonStagger)
  )

  requestAnimationFrame(() => {
    for (let [index, orbButton] of visibleOrbButtons.entries()) {
      orbButton.style.setProperty('--orb-button-load-delay', `${index * loadSequenceDurations.orbButtonStagger}ms`)
      orbButton.classList.add('orb-button-load-enter')
    }
  })

  await animationEnded
}

async function playOrbPanelLoadSequence() {
  if (!orbPanel) {
    return
  }

  orbPanel.classList.remove('orb-panel-animate')
  void orbPanel.offsetWidth

  const animationEnded = waitForAnimationEnd(orbPanel, loadSequenceDurations.orbPanel)
  orbPanel.classList.add('orb-panel-animate')
  await animationEnded
  orbPanel.classList.remove('orb-panel-animate')
}

async function runInitialLoadSequence(focusRestoredInput = false) {
  if (!hasPendingInitialLoadSequence) {
    if (focusRestoredInput) writeInput.focus({ preventScroll: true })
    await sortNotes('set-sort', `${window.selectedOrb}`)
    return
  }

  hasPendingInitialLoadSequence = false

  await playWritePanelLoadSequence()
  if (focusRestoredInput) writeInput.focus({ preventScroll: true })
  await playOrbButtonsLoadSequence()

  if (readSection) {
    readSection.classList.remove('load-stage-hidden')
  }

  await playOrbPanelLoadSequence()

  queuePriorityListsOrbAnimation(document.getElementById(`${window.selectedOrb}-orb-button`))

  await sortNotes('set-sort', `${window.selectedOrb}`)
}

function queuePriorityListsOrbAnimation(orbButton) {
  if (orbButton == null) {
    pendingPriorityListsOrbAnimation = null
    return
  }

  const orbButtonRect = orbButton.getBoundingClientRect()
  pendingPriorityListsOrbAnimation = {
    centerX: orbButtonRect.left + orbButtonRect.width / 2,
    centerY: orbButtonRect.top + orbButtonRect.height / 2
  }
}

function playPriorityListsOrbAnimation() {
  if (pendingPriorityListsOrbAnimation == null) {
    return
  }

  const animationOrigin = pendingPriorityListsOrbAnimation
  pendingPriorityListsOrbAnimation = null

  if (priorityListsOrbAnimationFrame != null) {
    cancelAnimationFrame(priorityListsOrbAnimationFrame)
  }

  priorityListsOrbAnimationFrame = requestAnimationFrame(() => {
    const visiblePriorityLists = Array.from(readNotesContainer.querySelectorAll('.read-notes-priority-container')).filter(priorityList => {
      return !priorityList.classList.contains('hidden-element')
    })

    for (let [index, priorityList] of visiblePriorityLists.entries()) {
      const priorityListRect = priorityList.getBoundingClientRect()
      const offsetX = animationOrigin.centerX - (priorityListRect.left + priorityListRect.width / 2)
      const offsetY = animationOrigin.centerY - (priorityListRect.top + priorityListRect.height / 2)

      priorityList.classList.remove('priority-list-orb-enter')
      priorityList.style.setProperty('--priority-list-orb-offset-x', `${offsetX}px`)
      priorityList.style.setProperty('--priority-list-orb-offset-y', `${offsetY}px`)
      priorityList.style.setProperty('--priority-list-orb-delay', `${index * 95}ms`)
      void priorityList.offsetWidth
      priorityList.classList.add('priority-list-orb-enter')
    }

    priorityListsOrbAnimationFrame = null
  })
}

function animateNoteIntoDoneOrb(noteContainer) {
  const doneOrbButton = document.getElementById('done-orb-button')

  if (noteContainer == null || doneOrbButton == null) {
    orblendEngine('orb-animation', '', '', 'done')
    return Promise.resolve()
  }

  const noteRect = noteContainer.getBoundingClientRect()
  const orbRect = doneOrbButton.getBoundingClientRect()
  const noteComputedStyle = getComputedStyle(noteContainer)
  const flightClone = noteContainer.cloneNode(true)
  const translateX = (orbRect.left + (orbRect.width / 2)) - (noteRect.left + (noteRect.width / 2))
  const translateY = (orbRect.top + (orbRect.height / 2)) - (noteRect.top + (noteRect.height / 2))
  const finalScale = Math.min(orbRect.width / noteRect.width, orbRect.height / noteRect.height) * 0.92
  const midScale = Math.max(finalScale * 2.6, 0.54)

  flightClone.removeAttribute('id')
  for (let cloneElement of flightClone.querySelectorAll('[id]')) {
    cloneElement.removeAttribute('id')
  }

  const clonedNoteTextContainer = flightClone.querySelector('.note-text-container')
  const clonedNoteContainerRender = flightClone.querySelector('.note-container-render')
  if (clonedNoteContainerRender != null) {
    clonedNoteTextContainer?.remove()
    clonedNoteContainerRender.classList.add('note-text-flight-surface')
  }

  flightClone.classList.add('done-note-flight')
  flightClone.style.left = `${noteRect.left}px`
  flightClone.style.top = `${noteRect.top}px`
  flightClone.style.width = `${noteRect.width}px`
  flightClone.style.height = `${noteRect.height}px`
  flightClone.style.borderWidth = noteComputedStyle.borderWidth
  flightClone.style.borderStyle = noteComputedStyle.borderStyle
  flightClone.style.borderColor = noteComputedStyle.borderColor
  flightClone.style.backgroundColor = noteComputedStyle.backgroundColor
  flightClone.style.borderRadius = noteComputedStyle.borderRadius
  flightClone.style.boxSizing = noteComputedStyle.boxSizing

  document.body.appendChild(flightClone)
  noteContainer.classList.add('done-note-origin-hidden')
  noteContainer.dataset.doneAnimating = 'true'

  const cleanup = () => {
    flightClone.remove()
  }

  setTimeout(() => {
    orblendEngine('orb-animation', '', '', 'done')
  }, Math.round(doneNoteFlightDuration * 0.72))

  if (typeof flightClone.animate != 'function') {
    return new Promise(resolve => {
      setTimeout(() => {
        cleanup()
        resolve()
      }, doneNoteFlightDuration)
    })
  }

  const animation = flightClone.animate([
    {
      transform: 'translate(0px, 0px) scale(1)',
      borderRadius: '20px',
      opacity: 1,
      filter: 'blur(0px)'
    },
    {
      transform: `translate(${translateX * 0.58}px, ${translateY * 0.58}px) scale(${midScale})`,
      borderRadius: '48px',
      opacity: 0.96,
      filter: 'blur(2px)'
    },
    {
      transform: `translate(${translateX}px, ${translateY}px) scale(${finalScale})`,
      borderRadius: '999px',
      opacity: 0.2,
      filter: 'blur(12px)'
    }
  ], {
    duration: doneNoteFlightDuration,
    easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
    fill: 'forwards'
  })

  return animation.finished.catch(() => undefined).then(() => {
    cleanup()
  })
}

// noteous preview 1.8: Personalização de Botões de Ação

let doneActionButton
let shareActionButton
let copyActionButton
let deleteActionButton
let restoreActionButton

// Objeto usado em renderNote para retornar a variável conforme a chamada ao construir a lista
const readNotesActionButtons = {
  done: doneActionButton,
  share: shareActionButton,
  copy: copyActionButton,
  delete: deleteActionButton,
  restore: restoreActionButton
}

const readNotesActionButtonsIcons = {
  done: 'check_circle',
  share: 'shortcut',
  copy: 'content_copy',
  delete: 'close',
  restore: 'undo'
}

const readNotesActionHandlers = {
  done: doneNote,
  share: shareNote,
  copy: copyNote,
  delete: deleteNote,
  restore: restoreNote
}


// VARIÁVEIS IMPORTANTES /////////////////////////////////////

let currentVersion = noteousVersion
window.noteIdEdit = 0 //usada para confirmar qual nota está sendo editada
window.editMode = false
let tabIndexCounter = 10
let sortActionSelection = ''
let labelTimeoutId = null // Para controlar o timeout da label
let readOptionsLabelSwapTimeoutId = null
window.selectedOrb = 'donutdough'
window.orbNotesCount = 0
let readOptionsVisible = false

const defaultReadOptionsLabel = 'Opções de organização'
let activeReadOptionsMenu = null
let userNotes = []

//função em variável para 'desbloquear' writeInput se tela é pequena
//usado em openNote() e exitEditMode()
let writeInputEdit = function (event) {
  writeInput.removeAttribute('readonly')
  writeInput.focus()
}

/////

async function syncInputRenderText(inputElement, renderElement, placeholder = '') {
  const inputValue = inputElement?.value || ''

  orblendEngine('hide-smart-calc-popup')

  if (inputValue === '') {
    if (renderElement && placeholder) {
      renderElement.innerHTML = `<span class="placeholder">${placeholder}</span>`
    } else if (renderElement) {
      renderElement.replaceChildren()
    }
    return
  }

  if (renderElement) {
    const renderedInput = await orblendEngine(
      'render-smart-calc',
      '',
      inputValue
    )
    if (inputElement.value === inputValue) {
      renderElement.innerHTML = renderedInput
    }
  }
}

function syncInputRenderScroll(inputElement, renderElement) {
  if (!inputElement || !renderElement) return
  const padding = parseFloat(getComputedStyle(inputElement).paddingRight) || 0
  const gutter = Math.max(inputElement.offsetWidth - inputElement.clientWidth, 0)
  renderElement.style.paddingRight = padding + gutter + 'px'
  renderElement.style.transform =
    `translate(${-inputElement.scrollLeft}px, ${-inputElement.scrollTop}px)`
}

function syncWriteInputRender() {
  syncInputRenderText(writeInput, writeInputRender, writeInput.placeholder)
  orblendEngine('smart-input-resize')
  syncSmartInputRenderScroll()
}

/////

// Função para mostrar temporariamente uma mensagem no read-options-label
function readOptionsMessage(message) {
  // Limpa qualquer timeout anterior
  if (labelTimeoutId) {
    clearTimeout(labelTimeoutId)
  }
  if (readOptionsLabelSwapTimeoutId) {
    clearTimeout(readOptionsLabelSwapTimeoutId)
    readOptionsLabelSwapTimeoutId = null
  }
  
  // Fade out
  readOptionsLabel.style.opacity = '0'
  
  setTimeout(() => {
    // Muda o texto
    readOptionsLabel.textContent = message
    
    // Fade in
    readOptionsLabel.style.opacity = '0.6'
    
    // Aguarda 1s e faz fade out + volta ao texto original
    labelTimeoutId = setTimeout(() => {
      readOptionsLabel.style.opacity = '0'
      
      setTimeout(() => {
        readOptionsLabel.textContent = defaultReadOptionsLabel
        readOptionsLabel.style.opacity = '0.6'
        labelTimeoutId = null
      }, 200)
    }, 1500)
  }, 200)
}

function setReadOptionsLabelText(text) {
  if (labelTimeoutId) {
    clearTimeout(labelTimeoutId)
    labelTimeoutId = null
  }
  if (readOptionsLabelSwapTimeoutId) {
    clearTimeout(readOptionsLabelSwapTimeoutId)
  }

  readOptionsLabel.style.opacity = '0'

  readOptionsLabelSwapTimeoutId = setTimeout(() => {
    readOptionsLabel.textContent = text
    readOptionsLabel.style.opacity = '0.6'
    readOptionsLabelSwapTimeoutId = null
  }, 180)
}

let readOptionsOverlay = document.createElement('div')
readOptionsOverlay.id = 'read-options-overlay'
readSection?.insertBefore(readOptionsOverlay, readHeader)

function updateReadOptionsUI() {
  const hasNotes = Array.isArray(userNotes) && userNotes.length > 0

  if (!hasNotes) {
    readOptionsVisible = false
    readOptions.classList.add('hidden-element')
    readOptions.classList.remove('read-options-collapsed')
  } else {
    readOptions.classList.remove('hidden-element')
    readOptions.classList.toggle('read-options-collapsed', !readOptionsVisible)
  }

  readOptionsToggleButton.classList.toggle('read-options-toggle-active', hasNotes && readOptionsVisible)
  orbPanel.setAttribute('aria-expanded', String(hasNotes && readOptionsVisible))
  orbPanel.setAttribute('aria-disabled', String(!hasNotes))
  orbPanel.setAttribute(
    'aria-label',
    hasNotes && readOptionsVisible ? 'Ocultar opções de leitura' : 'Mostrar opções de leitura'
  )
  if (readOptionsOverlay) {
    readOptionsOverlay.classList.toggle('active', hasNotes && readOptionsVisible)
  }
}

// Apply initial state
updateReadOptionsUI()


////////

function navLink() {
  location.replace('./hub.html')
}
document.querySelector('#nav-link')?.addEventListener('click', navLink)

////

function renderNoteousVersionLabel() {
  noteousVersionLabel.innerHTML = `<span>noteous preview</span> 2ª Geração`
}
renderNoteousVersionLabel()

//INICIALIZAÇÃO //////////////////////////////////////////////

let noteousSettings = storage.getSettings()

const databases = (indexedDB && indexedDB.databases) ? await indexedDB.databases() : []
const hasNoteousIDB = databases.some(db => db.name === 'NoteousIDB')

if (hasNoteousIDB) {
  userNotes = await storage.getAllNotes('createdAt', 'prev')
}
updateReadOptionsUI()

if (userNotes.length == 0) {
  window.scrollTo(0, 0)
}

window.selectedOrb = 'donutdough'

serviceWorkerRegister()
loadNoteous('check-settings')
orblendEngine('enable-smart-calc')
syncWriteInputRender()

/////////////////////////////////////////////////////////////

//welcomeToNoteous --> ao acessar 1ª vez ou nova versão
function welcomeToNoteous(context, subcontext) {
  //1.0 -- 1.4.5
  //Primeiro aplica tema claro, armazenando informações no LocalStorage
  //Configurações da tela de boas vindas: criar elementos e simultaneamente adicionar informações. Primeiro acesso e nova versão separados, o que resulta em código duplicado

  //1.5
  // Nenhum tema é aplicado: usuário deve primeiro aceitar armazenamento
  // Configuração da tela de boas vindas: primeiro renderiza interface, depois adiciona informações se for primeiro acesso ou nova versão, o que economiza código

  //context --> renderizar 'elementos de boas vindas'/renderizar tela de policies
  //subcontext --> primeiro acesso ou nova versão
  if (context == 'render-welcome') {
    body.innerHTML = ''

    //Section, Panel, TitleContainer
    let greetingSection = document.createElement('div')
    greetingSection.classList.add('greeting-section')

    let greetingPanel = document.createElement('div')
    greetingPanel.classList.add('greeting-panel')

    let greetingTitleContainer = document.createElement('div')
    greetingTitleContainer.classList.add('greeting-title-container')

    //Titles
    let greetingTitle1 = document.createElement('p')
    greetingTitle1.classList.add('greeting-title1')

    let greetingTitle2 = document.createElement('p')
    greetingTitle2.classList.add('greeting-title2')
    greetingTitleContainer.append(greetingTitle2)

    let greetingTitle3 = document.createElement('p')
    greetingTitle3.classList.add('greeting-title3')
    greetingTitleContainer.append(greetingTitle3)
    
    //greetingDescriptions

    let greetingDescriptionTitle = document.createElement('p')
    greetingDescriptionTitle.classList.add('greeting-description-title')

    let greetingDescriptionContainerAll = document.createElement('section')
    let greetingDescriptionContainer1 = document.createElement('div')
    let greetingDescriptionContainer2 = document.createElement('div')
    let greetingDescriptionContainer3 = document.createElement('div')
    let greetingDescriptionContainer4 = document.createElement('div')

    greetingDescriptionContainerAll.classList.add(
      'greeting-description-container-all'
    )

    greetingDescriptionContainer1.classList.add(
      'greeting-description-container'
    )
    greetingDescriptionContainer2.classList.add(
      'greeting-description-container'
    )
    greetingDescriptionContainer3.classList.add(
      'greeting-description-container'
    )
    greetingDescriptionContainer4.classList.add(
      'greeting-description-container'
    )

    let greetingDescription1Image = document.createElement('img')
    let greetingDescription2Image = document.createElement('img')
    let greetingDescription3Image = document.createElement('img')
    let greetingDescription4Image = document.createElement('img')

    greetingDescription1Image.classList.add('greeting-description-image')
    greetingDescription2Image.classList.add('greeting-description-image')
    greetingDescription3Image.classList.add('greeting-description-image')
    greetingDescription4Image.classList.add('greeting-description-image')

    let greetingDescription1 = document.createElement('p')
    let greetingDescription2 = document.createElement('p')
    let greetingDescription3 = document.createElement('p')
    let greetingDescription4 = document.createElement('p')

    greetingDescription1.classList.add('greeting-description-point')
    greetingDescription2.classList.add('greeting-description-point')
    greetingDescription3.classList.add('greeting-description-point')
    greetingDescription4.classList.add('greeting-description-point')

    //Next Button
    let btnNext = document.createElement('button')
    btnNext.classList.add('greeting-buttons')
    btnNext.appendChild(document.createTextNode('Continuar →'))
    btnNext.addEventListener('click', () => {
      if (noteousSettings == null || noteousSettings?.noteousApp?.acceptedTermsVersion != termsVersion) {
        welcomeToNoteous('render-policies')
      } else {
        loadNoteous('set-settings')
        location.reload()
      }
    })

    //Appends
    greetingPanel.append(
      greetingTitle1,
      greetingTitleContainer,
      greetingDescriptionTitle,
      greetingDescriptionContainerAll,
      btnNext
    )
    greetingSection.append(greetingPanel)
    body.append(greetingSection)

    ////////////////////////////////////////////////

    if (subcontext == 'first-access') {
      greetingPanel.classList.add('orbs-glow')
      greetingTitle1.append(document.createTextNode('Boas-vindas ao'))
      greetingTitle2.append(document.createTextNode('noteous preview'))
      greetingTitle3.append(document.createTextNode('2ª Geração'))
      greetingDescriptionTitle.append(
        document.createTextNode(
          'Suas notas sempre à mão'
        )
      )
      greetingDescription1.classList.add('no-image')
      greetingDescription1.innerHTML = `<span class="greeting-description-intro">Teste os novos recursos</span>Você está no noteous preview. Aqui você tem acesso antecipado aos novos recursos que chegarão no futuro ao noteous ✨`

      greetingDescription2.innerHTML = `<span class="greeting-description-intro">Suas notas sempre à mão</span><br>noteous é totalmente privado e pessoal 📝 Você não precisa de internet para acessar suas notas (*em navegadores compatíveis)`

      greetingDescription3.innerHTML = `<span class="greeting-description-intro">Design incrível</span> <br>noteous tem um design inovador: você nunca viu nada igual ✨ Além disso, a inteligência do <strong>orblend engine</strong> até mesmo mostra o total de uma conta que você escrever`

      greetingDescription4.innerHTML = `<span class="greeting-description-intro">Sempre em dia</span><br>noteous preview está em constante melhoria 🍩 As atualizações da 2ª Geração chegam de forma instantânea e gratuita`

      greetingDescription2Image.setAttribute('src', './assets/images/greeting-highlights.webp')
      greetingDescription3Image.setAttribute('src', './assets/images/greeting-usage.webp')
      greetingDescription4Image.setAttribute('src', './assets/images/greeting-update.webp')

      greetingDescriptionContainer1.append(
        greetingDescription1Image,
        greetingDescription1
      )
      greetingDescriptionContainer2.append(
        greetingDescription2Image,
        greetingDescription2
      )
      greetingDescriptionContainer3.append(
        greetingDescription3Image,
        greetingDescription3
      )
      greetingDescriptionContainer4.append(
        greetingDescription4Image,
        greetingDescription4
      )

      greetingDescriptionContainerAll.append(
        greetingDescriptionContainer1,
        greetingDescriptionContainer2,
        greetingDescriptionContainer3,
        greetingDescriptionContainer4
      )
    } else if (subcontext == 'new-version') {
      greetingPanel.classList.add('orbs-glow')
      greetingTitle1.append(document.createTextNode('Boas-vindas ao'))
      greetingTitle2.append(document.createTextNode('noteous preview'))
      greetingTitle3.append(document.createTextNode('2ª Geração'))
      greetingDescriptionTitle.append(
        document.createTextNode(
          'Você recebeu a segunda atualização da série 2.5'
        )
      )
        
      greetingDescription1.innerHTML = `✨ Novidade: gostou do noteous e gostaria que um amigo também pudesse testar? Agora você pode compartilhar um link por mensagem \n Acesse •••• a Central de Recursos`

      greetingDescription1Image.setAttribute('src', './assets/images/greeting-share-app.webp')

      greetingDescriptionContainer1.append(
        greetingDescription1Image,
        greetingDescription1
      )

      greetingDescriptionContainerAll.append(
        greetingDescriptionContainer1
      )

  } else if (subcontext == 'update-storage') {
      const localNotesData = JSON.parse(localStorage.getItem('noteous-main') || '[]')
      const notesCount = localNotesData.length
      window.scrollTo(0, 0)

      greetingPanel.classList.remove('orbs-glow')
      greetingPanel.innerHTML = ''
      greetingTitle1.append(document.createTextNode('Boas-vindas ao'))
      greetingTitle2.append(document.createTextNode('noteous preview'))
      greetingTitle3.append(document.createTextNode('2ª Geração'))
      greetingDescriptionTitle.append(
        document.createTextNode(
          'Atualização importante'
        )
      )
      greetingDescription1.classList.add('no-image')
      greetingDescription1.innerHTML = `✨ noteous foi atualizado com uma nova arquitetura interna, que usa uma tecnologia de armazenamento mais eficiente`

      greetingDescription2.classList.add('no-image')
      greetingDescription2.innerHTML = `📝 Para continuar a usar o noteous, suas notas precisam ser atualizadas para o novo armazenamento. <br> <br> Você tem ${notesCount} notas. Nenhum dado será perdido. <br> <br>  Clique em Atualizar notas para iniciar`

      greetingDescription3.classList.add('no-image')
      greetingDescription3.innerHTML = `Por segurança, será baixada uma Cópia das suas notas. Clique em <strong>Atualizar notas para iniciar</strong>`

      greetingDescriptionContainer1.append(
        greetingDescription1
      )
      greetingDescriptionContainer2.append(
        greetingDescription2
      )
      greetingDescriptionContainer3.append(
        greetingDescription3
      )

      greetingDescriptionContainerAll.append(
        greetingDescriptionContainer1,
        greetingDescriptionContainer2,
        greetingDescriptionContainer3
      )

    let btnUpdate = document.createElement('button')
    btnUpdate.classList.add('greeting-buttons')
    btnUpdate.textContent = 'Atualizar notas'
    btnUpdate.addEventListener('click', async () => {

      const notesData = {
        notes: localNotesData,
        exportDate: Date.now(),
        totalNotes: localNotesData.length,
        noteousVersion: currentVersion
      }

      const dataStr = JSON.stringify(notesData, null, 2)
      
      const date = new Date()
      const day = String(date.getDate()).padStart(2, '0')
      const month = String(date.getMonth() + 1).padStart(2, '0')
      const year = String(date.getFullYear()).slice(-2)
      const hours = String(date.getHours()).padStart(2, '0')
      const minutes = String(date.getMinutes()).padStart(2, '0')
      const seconds = String(date.getSeconds()).padStart(2, '0')
      const dateFormatted = `${day}${month}${year}-${hours}${minutes}${seconds}`
      
      const fileName = `noteous - ${dateFormatted} - Cópia de Notas.txt`

      const dataBlob = new Blob([dataStr], { type: 'text/plain' })
      const link = document.createElement('a')
      link.href = URL.createObjectURL(dataBlob)
      link.download = fileName
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(link.href)

      btnUpdate.disabled = true
      
      try {
        await storage.saveAllNotes(localNotesData)
        
        localStorage.removeItem('noteous-main')
      
        btnUpdate.textContent = '✅ Notas atualizadas'
        
        setTimeout(() => {
          loadNoteous('set-settings')
          location.reload()
        }, 2000)
      } catch (err) {
        console.error(err)
        btnUpdate.disabled = false
        btnUpdate.textContent = 'Erro ao atualizar. Tente novamente.'
      }
    })
    
    greetingPanel.append(
      greetingTitle1,
      greetingTitle2,
      greetingTitle3,
      greetingTitleContainer,
      greetingDescriptionTitle,
      greetingDescriptionContainerAll,
      btnUpdate
    )
    greetingSection.append(greetingPanel)
    body.append(greetingSection)
  }
  } else if (context == 'render-policies') {
    let greetingPanel = document.querySelector('.greeting-panel')
    greetingPanel.classList.remove('orbs-glow')
    greetingPanel.innerHTML = ''

    let greetingTitleContainer = document.createElement('div')
    greetingTitleContainer.classList.add('greeting-title-container', 'row-direction')

    let greetingTitle1 = document.createElement('p')
    greetingTitle1.classList.add('greeting-title1')

    let greetingTitle2 = document.createElement('p')
    greetingTitle2.classList.add('greeting-title2')
    greetingTitleContainer.append(greetingTitle2)

    greetingTitle1.append(document.createTextNode('Boas-vindas ao'))
    greetingTitle2.append(document.createTextNode('noteous preview'))

    let greetingPoliciesTitle = document.createElement('p')
    greetingPoliciesTitle.classList.add('greeting-description-title')
    if (noteousSettings != null && noteousSettings?.noteousApp?.noteousVersion < 1.61) {
      greetingPoliciesTitle.innerHTML =
      'Para continuar, você precisa aceitar os termos a seguir'
    } else {
      greetingPoliciesTitle.innerHTML = 'Para continuar, você precisa aceitar os termos a seguir'
    }

    let greetingPoliciesContainer = document.createElement('div')
    greetingPoliciesContainer.classList.add('greeting-policies-container')

    let greetingPoliciesNotice = document.createElement('p')
    greetingPoliciesNotice.classList.add('greeting-policies-text')
    greetingPoliciesNotice.innerHTML = `<em> ⚠️ Importante: Você está acessando o noteous preview, que é um canal de testes do noteous. Ao continuar, você está ciente que este aplicativo pode apresentar erros e instabilidades.</em> <br>`
    
    let greetingPoliciesNoticeLink = document.createElement('p')
    greetingPoliciesNoticeLink.classList.add('greeting-policies-text-link')
    greetingPoliciesNoticeLink.innerHTML = `<strong>Se preferir, acesse a versão estável do noteous ↗ <strong> <br> <br>`
    greetingPoliciesNoticeLink.addEventListener('click', () => {
      location.replace('https://noteous.app')
    })

    let greetingPoliciesTermsUse = document.createElement('p')
    greetingPoliciesTermsUse.classList.add('greeting-policies-text')
    let greetingPoliciesPrivacyPolicy = document.createElement('p')
    greetingPoliciesPrivacyPolicy.classList.add('greeting-policies-text')

    greetingPanel.append(
      greetingTitle1,
      greetingTitleContainer,
      greetingPoliciesTitle,
      greetingPoliciesContainer
    )

    fetch('./policies.json')
      .then(policies => policies.json())
      .then(policies => {
        let noteousPolicies = policies

        let greetingPoliciesTitle2 = document.createElement('p')
        greetingPoliciesTitle2.classList.add('greeting-description-title')
        greetingPoliciesTitle2.append('Termos de Uso')

        for (let char of noteousPolicies.termsUse) {
          greetingPoliciesTermsUse.append(char)
          if (char == '\n') {
            greetingPoliciesTermsUse.append(
              document.createElement('br'),
              document.createElement('br')
            )
          }
        }

        let greetingPoliciesTitle3 = document.createElement('p')
        greetingPoliciesTitle3.classList.add('greeting-description-title')
        greetingPoliciesTitle3.append('Política de Privacidade')

        for (let char of noteousPolicies.privacyPolicy) {
          greetingPoliciesPrivacyPolicy.append(char)
          if (char == '\n') {
            greetingPoliciesPrivacyPolicy.append(
              document.createElement('br'),
              document.createElement('br')
            )
          }
        }

        let greetingPoliciesTitle4 = document.createElement('p')
        greetingPoliciesTitle4.classList.add('greeting-policies-warning')
        greetingPoliciesTitle4.innerHTML =
        '⚠️ Conforme explicado na Política de Privacidade, suas anotações são salvas localmente no dispositivo. Ou seja: se você limpar os dados, suas notas serão  apagadas. <strong>Para evitar perda de dados, use o recurso Cópias de Notas na Central de Recursos</strong>'

        let greetingPoliciesTitle5 = document.createElement('p')
        greetingPoliciesTitle5.classList.add('greeting-policies-description')
        greetingPoliciesTitle5.innerHTML = 'Ao clicar no botão Aceito, você concorda com as condições dos Termos de Uso e Política de Privacidade. Se não aceitar estas condições, não poderá usar o aplicativo.'

        greetingPoliciesContainer.append(
          greetingPoliciesNotice,
          greetingPoliciesNoticeLink,
          greetingPoliciesTitle2,
          greetingPoliciesTermsUse,
          greetingPoliciesTitle3,
          greetingPoliciesPrivacyPolicy,
          greetingPoliciesTitle4,
          greetingPoliciesTitle5
        )
      })

    //Next Button
    let btnAccept = document.createElement('button')
    btnAccept.classList.add('greeting-buttons')
    document.querySelector('.greeting-panel').append(btnAccept)
    btnAccept.appendChild(document.createTextNode('Aceito ✔'))
    btnAccept.addEventListener('click', () => {
      const localNotes = localStorage.getItem('noteous-main')
      if (localNotes && JSON.parse(localNotes).length > 0) {
        welcomeToNoteous('render-welcome','update-storage')
      } else {
        loadNoteous('set-settings')
        location.reload()
      }
    })
  }
}

// CONFIGURAÇÕES DE TEMA ////////////////////////////////////
function noteousTheme(context) {
  //context => recuperar tema, trocar tema, aplicar tema claro, aplicar tema escuro
  if (context == 'retrieve-theme') {
    if (noteousSettings.look.luminosity == 'light') {
      noteousTheme('set-theme-light')
    } else if (noteousSettings.look.luminosity == 'dark') {
      noteousTheme('set-theme-dark')
    }
  } else if (context == 'change-theme') {
    if (noteousSettings.look.luminosity == 'light') {
      noteousTheme('set-theme-dark')
    } else if (noteousSettings.look.luminosity == 'dark') {
      noteousTheme('set-theme-light')
    }
  } else if (context == 'set-theme-light') {
    noteousSettings.look.luminosity = 'light'
    noteousSettings.look.hue = '--hue: 45;'
    noteousSettings.look.saturation = '--saturation: 20%;'
    noteousSettings.look.lumBack = '--lum-back: 95%;'
    noteousSettings.look.lumMid = '--lum-mid: 70%;'
    noteousSettings.look.lumFront = '--lum-front: 15%;'
    noteousSettings.look.lumFrontInverse = '--lum-front-inverse: 95%;'
    noteousSettings.look.accentSaturation = '--accent-saturation: 20%;'
    noteousSettings.look.accentLum = '--accent-lum: 60%;'
    noteousSettings.look.lumAccentContainer = '--lum-accent-container: 65%;'
    noteousSettings.look.orbBackdropBlur = '--orb-backdrop-blur: 2.5px;'
    noteousSettings.look.orbBackdropBrightness = '--orb-backdrop-brightness: 108%;'

    storage.saveSettings(noteousSettings)
    injectCSSOnRoot()
  } else if (context == 'set-theme-dark') {
    noteousSettings.look.luminosity = 'dark'
    noteousSettings.look.hue = '--hue: 45;'
    noteousSettings.look.saturation = '--saturation: 20%;'
    noteousSettings.look.lumBack = '--lum-back: 4%;'
    noteousSettings.look.lumMid = '--lum-mid: 30%;'
    noteousSettings.look.lumFront = '--lum-front: 90%;'
    noteousSettings.look.lumFrontInverse = '--lum-front-inverse: 15%;'
    noteousSettings.look.accentSaturation = '--accent-saturation: 10%;'
    noteousSettings.look.accentLum = '--accent-lum: 60%;'
    noteousSettings.look.lumAccentContainer = '--lum-accent-container: 32%;'
    noteousSettings.look.orbBackdropBlur = '--orb-backdrop-blur: 3px;'
    noteousSettings.look.orbBackdropBrightness = '--orb-backdrop-brightness: 150%;'

    storage.saveSettings(noteousSettings)
    injectCSSOnRoot()
  }
}

//////////

function injectCSSOnRoot() {
  document.querySelector(
    ':root'
  ).style.cssText = `${noteousSettings.look.baseRem} ${noteousSettings.look.hue} ${noteousSettings.look.saturation}
${noteousSettings.look.lumBack}
${noteousSettings.look.lumMid}
${noteousSettings.look.lumFront}
${noteousSettings.look.lumFrontInverse}
${noteousSettings.look.accentSaturation}
${noteousSettings.look.accentLum}
${noteousSettings.look.lumAccentContainer}
${noteousSettings.look.orbBackdropBlur}
${noteousSettings.look.orbBackdropBrightness}`
}

//loadNoteous --> ao carregar noteous, realiza verificações
function loadNoteous(context) {
  if (context == 'check-settings') {
    //JÁ ACESSOU NOTEOUS --> recupera dados
    if (noteousSettings != null) {
      //VERIFICA SE HÁ NOVA VERSÃO
      if (noteousSettings?.noteousApp?.noteousVersion != currentVersion) {
        //SE HÁ NOVA VERSÃO
        welcomeToNoteous('render-welcome', 'new-version')
      } else {
        //SE NÃO HÁ NOVA VERSÃO

        prepareInitialLoadSequence()

        //Aplica último tema
        noteousTheme('retrieve-theme')

        //Aplica última orientação de listas de prioridade
        priorityListsOrientation('retrieveOrientation')

        startSmartInfoHandler(noteousSettings)
        orblendEngine('app-load', '', userNotes)

        orblendEngine('on-change-input')

        if (location.search.includes('share=true')) {
          writeLabel.innerHTML = 'Esse texto foi recebido'
          history.replaceState({}, document.title, location.pathname)
        }
        //Aplica borda como double
        noteousSettings.priority = noteousSettings.priorityOrder[0]
        storage.saveSettings(noteousSettings)
        notePriority('retrieve-priority', noteousSettings.priority)

        runInitialLoadSequence(noteousSettings.input !== '' && noteousSettings.noteId == 0)
      }
    } else if (noteousSettings == null) {
      //NÃO HÁ CONFIGURAÇÕES --> PRIMEIRO ACESSO AO NOTEOUS
      //1.5 --> não armazenar noteousSettings: aguardar usuário aceitar

      let domain = location.hostname
      if (domain == "noteous.vercel.app") {
        location.replace('https://noteous.app')
      } else if (domain == 'noteouspreview.vercel.app'){
        location.replace('https://preview.noteous.app')
      }

      welcomeToNoteous('render-welcome', 'first-access')
    }
  }

  if (context == 'set-settings') {
    //Registro de primeiro acesso
    let accessDate
    let promptTimes
    let doneSurvey
    let bonusCode
    if (noteousSettings == null) {
      accessDate = Date.now()
      promptTimes = 0
      doneSurvey = false
    } else {
      if (noteousSettings?.noteousApp?.firstAccess == null) {
        accessDate = Date.now()
        accessDate = accessDate - 907200000
        promptTimes = 0
        doneSurvey = false
      } else if (noteousSettings?.noteousApp?.firstAccess !== null) {
        accessDate = noteousSettings.noteousApp.firstAccess
        promptTimes = noteousSettings.noteousApp.surveyPrompt
        doneSurvey = noteousSettings.noteousApp.surveyStatus
        bonusCode = noteousSettings.noteousApp.surveyBonus
      }
    }

    //1.Limpar configurações (elimina propriedades de versões antigas, como :theme)
    noteousSettings = {}
    storage.saveSettings(noteousSettings)

    //2.Aplicar novas configurações
    //preview 1.8: sort agora é objeto com time e action
    noteousSettings = {
      noteousApp: { noteousVersion: currentVersion, installPrompt: 0, acceptedTermsVersion: termsVersion, firstAccess: accessDate, surveyStatus: doneSurvey, surveyPrompt: promptTimes, surveyBonus: bonusCode },
      orbsIndex: ['done', 'donutdough'],
      selectedOrb: 'donutdough',
      sort: { time: 'recent', action: 'editedAt' },
      priority: 'double',
      priorityOrder: ['double', 'solid', 'dotted'], // preview 1.8: ordem das listas de prioridade
      priorityOrientation: 'column',
      actionButtons: ['done', 'share', 'copy', 'delete', 'restore'],
      input: '',
      noteId: 0,
      fileId: 0,
      look: { baseRem: '--base-rem: 100%;' }
    }
    storage.saveSettings(noteousSettings)

    //2.1. Aplicar configurações de tema
    noteousTheme('set-theme-dark')
  }
}

////

function applyWritePanelPriority(priority, elements) {
  for (const element of elements) {
    for (const option of ['solid', 'double', 'dotted']) {
      element.classList.toggle(`priority-${option}`, priority === option)
    }
  }
}

function notePriority(context, priority) {

  if (context == 'retrieve-priority') {
    priorityButton.disabled = false
    applyWritePanelPriority(priority, [priorityButton, writeInputWrapper, writeButtonsContainer])
    noteousSettings.priority = priority
  } else if (context == 'change-priority') {
    const order = noteousSettings.priorityOrder
    const next = order[(order.indexOf(priority) + 1) % order.length]
    applyWritePanelPriority(next, [priorityButton, writeInputWrapper, writeButtonsContainer])
    noteousSettings.priority = next
    storage.saveSettings(noteousSettings)
  }
  if (!window.editMode && !highlightedNote && !isDynamicSort() && readNotesContainer.isConnected && selectedListContainer.isConnected) {
    showSelectedPriorityList(true)
  }
}

let prioritySwapAnimations = []
let prioritySwapLayers = []

function clearPrioritySwap() {
  prioritySwapAnimations.forEach(animation => animation.cancel())
  prioritySwapLayers.forEach(layer => layer.remove())
  prioritySwapAnimations = []
  prioritySwapLayers = []
}

function prioritySwapFrame(element) {
  const rect = element.getBoundingClientRect()
  const style = getComputedStyle(element)
  const viewport = element.parentElement === selectedListContainer
    ? selectedListContainer.getBoundingClientRect()
    : rect
  const left = Math.max(rect.left, viewport.left)
  const top = Math.max(rect.top, viewport.top)
  const right = Math.min(rect.right, viewport.right)
  const bottom = Math.min(rect.bottom, viewport.bottom)
  return {
    left: `${left}px`,
    top: `${top}px`,
    width: `${Math.max(0, right - left)}px`,
    height: `${Math.max(0, bottom - top)}px`,
    borderWidth: style.borderWidth,
    borderRadius: element.classList.contains('priority-list-pill')
      ? `${Math.min(parseFloat(style.borderTopLeftRadius), rect.width / 2, rect.height / 2)}px`
      : style.borderRadius
  }
}

function animatePrioritySwap(selected, destinationPill, before, stationaryPills) {
  const duration = 650
  const easing = 'cubic-bezier(0.2, 0, 0, 1)'
  const createShell = (style, start, end) => {
    const shell = document.createElement('div')
    shell.className = 'priority-swap-layer'
    shell.style.borderStyle = style.borderStyle
    shell.style.borderColor = style.borderColor
    shell.style.backgroundColor = style.backgroundColor
    document.body.append(shell)
    prioritySwapLayers.push(shell)
    prioritySwapAnimations.push(shell.animate([
      { ...start, opacity: 1, offset: 0 },
      { ...end, opacity: 1, offset: 0.8 },
      { ...end, opacity: 0, offset: 1 }
    ], { duration, easing, fill: 'both' }))
  }

  createShell(before.listStyle, before.list, prioritySwapFrame(destinationPill))
  createShell(before.pillStyle, before.pill, prioritySwapFrame(selected))
  prioritySwapAnimations.push(before.snapshot.animate(
    [{ opacity: 1 }, { opacity: 0 }],
    { duration: 220, easing: 'ease-out', fill: 'both' }
  ))
  prioritySwapAnimations.push(selected.animate(
    [{ opacity: 0, offset: 0 }, { opacity: 0, offset: 0.45 }, { opacity: 1, offset: 1 }],
    { duration, easing: 'ease-out', fill: 'both' }
  ))
  prioritySwapAnimations.push(destinationPill.animate(
    [{ opacity: 0 }, { opacity: 0, offset: 0.8 }, { opacity: 1 }],
    { duration, fill: 'both' }
  ))
  for (const [pill, rect] of stationaryPills) {
    const end = pill.getBoundingClientRect()
    prioritySwapAnimations.push(pill.animate([
      { transform: `translate(${rect.left - end.left}px, ${rect.top - end.top}px)` },
      { transform: 'translate(0, 0)' }
    ], { duration, easing }))
  }
  const animations = prioritySwapAnimations
  Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
    if (prioritySwapAnimations === animations) clearPrioritySwap()
  })
}

function showSelectedPriorityList(animate = false) {
  clearPrioritySwap()
  if (isDynamicSort()) return

  const previous = selectedListContainer.firstElementChild
  const selected = readNotesLists[noteousSettings.priority]
  if (!selected) return
  const previousPriority = Object.keys(readNotesLists).find(priority => readNotesLists[priority] === previous)
  const sourcePill = readNotesContainer.querySelector(`[data-priority-pill="${noteousSettings.priority}"]`)
  const shouldAnimate = animate && previous && previous !== selected && previous.querySelector('.note-container') && sourcePill && !sourcePill.hidden &&
    typeof selected.animate === 'function' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  let before
  let stationaryPills = []
  if (shouldAnimate) {
    const listStyle = getComputedStyle(previous)
    const pillStyle = getComputedStyle(sourcePill)
    const captureStyle = style => ({
      borderStyle: style.borderStyle,
      borderColor: style.borderColor,
      backgroundColor: style.backgroundColor
    })
    const snapshotContent = previous.cloneNode(true)
    const originals = [previous, ...previous.querySelectorAll('*')]
    const copies = [snapshotContent, ...snapshotContent.querySelectorAll('*')]
    originals.forEach((original, index) => {
      const computed = getComputedStyle(original)
      for (const property of computed) {
        copies[index].style.setProperty(property, computed.getPropertyValue(property))
      }
      copies[index].style.animation = 'none'
      copies[index].style.transition = 'none'
    })
    snapshotContent.removeAttribute('id')
    snapshotContent.querySelectorAll('[id]').forEach(element => element.removeAttribute('id'))
    const snapshot = document.createElement('div')
    snapshot.classList.add('priority-swap-snapshot')
    snapshot.setAttribute('aria-hidden', 'true')
    snapshot.inert = true
    const list = prioritySwapFrame(previous)
    const listRect = previous.getBoundingClientRect()
    snapshotContent.style.setProperty('position', 'absolute', 'important')
    Object.assign(snapshotContent.style, {
      left: `${listRect.left - parseFloat(list.left)}px`,
      top: `${listRect.top - parseFloat(list.top)}px`,
      width: `${listRect.width}px`,
      height: `${listRect.height}px`,
      margin: '0'
    })
    snapshot.append(snapshotContent)
    Object.assign(snapshot.style, {
      left: list.left, top: list.top, width: list.width, height: list.height,
      overflow: 'hidden', pointerEvents: 'none', zIndex: '98'
    })
    document.body.append(snapshot)
    prioritySwapLayers.push(snapshot)
    before = {
      list, pill: prioritySwapFrame(sourcePill), snapshot,
      listStyle: captureStyle(listStyle), pillStyle: captureStyle(pillStyle)
    }
    stationaryPills = Array.from(readNotesContainer.querySelectorAll('.priority-list-pill:not([hidden])'))
      .filter(pill => pill !== sourcePill)
      .map(pill => [pill, pill.getBoundingClientRect()])
  }
  if (previous !== selected) selectedListContainer.replaceChildren(selected)
  selected.classList.remove('hidden-element')
  selectedListContainer.hidden = !selected.querySelector('.note-container')

  for (const priority of noteousSettings.priorityOrder) {
    if (priority !== noteousSettings.priority) readNotesLists[priority].remove()
    let pill = readNotesContainer.querySelector(`[data-priority-pill="${priority}"]`)
    if (!pill) {
      pill = document.createElement('button')
      pill.type = 'button'
      pill.dataset.priorityPill = priority
      pill.className = `priority-list-pill priority-${priority}`
      const countLabel = document.createElement('span')
      countLabel.className = 'priority-list-count'
      pill.append(countLabel)
      pill.addEventListener('click', () => {
        if (window.editMode || highlightedNote) return
        noteousSettings.priority = priority
        applyWritePanelPriority(priority, [priorityButton, writeInputWrapper, writeButtonsContainer])
        storage.saveSettings(noteousSettings)
        showSelectedPriorityList(true)
      })
      priorityPillsContainer.append(pill)
    }
    const labels = { solid: 'Sólida', double: 'Dupla', dotted: 'Pontilhada' }
    const count = readNotesLists[priority].querySelectorAll('.note-container').length
    pill.querySelector('.priority-list-count').textContent = count
    pill.setAttribute('aria-label', `Selecionar lista de prioridade ${labels[priority].toLowerCase()}, ${count} ${count === 1 ? 'nota' : 'notas'}`)
    pill.hidden = priority === noteousSettings.priority || count === 0
  }
  priorityPillsContainer.hidden = !priorityPillsContainer.querySelector('.priority-list-pill:not([hidden])')
  if (shouldAnimate) {
    const destinationPill = readNotesContainer.querySelector(`[data-priority-pill="${previousPriority}"]`)
    animatePrioritySwap(selected, destinationPill, before, stationaryPills)
  }
}

writeInput.addEventListener('focus', () => {
    if (window.selectedOrb == 'done') {
      document.getElementById('donutdough-orb-button')?.click()
    }
    writeInputArea.classList.add('focus-input')
    writeInputWrapper.classList.add('focus-input')
    writeButtonAdd.classList.add('focus-input')
    writeButtonsContainer.classList.add('focus-input')
    notePriority('retrieve-priority', noteousSettings.priority)
})

if (!window.matchMedia('(max-width: 600px)').matches) writeInput.focus()

writeInput.addEventListener('scroll', () => {
  syncSmartInputRenderScroll()
})

writeInput.addEventListener('blur', () => {
    writeInputArea.classList.remove('focus-input')
    writeInputWrapper.classList.remove('focus-input')
    writeButtonAdd.classList.remove('focus-input')
    writeButtonsContainer.classList.remove('focus-input')


})

priorityButton.addEventListener('click', () => {
  writeInput.focus()
  notePriority('change-priority', noteousSettings.priority)
})

//////////

readOptionsSearchInput.addEventListener('input', async () => {
  await renderNote('render-all', '', window.selectedOrb, readOptionsSearchInput.value)
})

readOptionsSearchInput.addEventListener('focus', () => {
  closeReadOptionsMenu()
})

function toggleReadOptions() {
  if (readHeader.classList.contains('invisible-element') || !Array.isArray(userNotes) || userNotes.length === 0) {
    return
  }

  closeReadOptionsMenu()
  readOptionsVisible = !readOptionsVisible
  updateReadOptionsUI()
}

orbPanel.addEventListener('click', toggleReadOptions)
orbPanel.addEventListener('keydown', event => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    if (!event.repeat) toggleReadOptions()
  }
})

enableOverlayDismiss(readOptionsOverlay, () => {
  if (readOptionsVisible) {
    closeReadOptionsMenu()
    readOptionsVisible = false
    updateReadOptionsUI()
  }
})

//////////

const readOptionsMenus = {
  orientation: {
    label: 'Listas de Prioridade',
    getActiveValue: () => noteousSettings.priorityOrientation,
    options: [
      { value: 'row', label: 'Listas Horizontais', icon: 'view_agenda' },
      { value: 'column', label: 'Listas Verticais', icon: 'view_agenda' }
    ],
    onSelect: (value) => {
      setPriorityListsOrientation(value)
    }
  },
  sortAction: {
    label: 'Critério de Ordenação',
    getActiveValue: () => noteousSettings.sort.action,
    options: [
      { value: 'editedAt', label: 'Ordenar por Edição', icon: 'edit_note' },
      { value: 'id', label: 'Ordenar por Criação', icon: 'post_add' },
      { value: 'dynamic', label: 'Ordenação Dinâmica', icon: 'auto_awesome' }
    ],
    onSelect: (value) => {
      setSortAction(value)
    }
  },
  sortTime: {
    label: 'Ordem das Notas',
    getActiveValue: () => noteousSettings.sort.time,
    options: [
      { value: 'recent', label: 'Mais Recentes', icon: 'arrow_downward' },
      { value: 'old', label: 'Mais Antigas', icon: 'arrow_upward' }
    ],
    onSelect: (value) => {
      setSortTime(value)
    }
  }
}

function splitReadOptionsMenuLabel(label) {
  const labelWords = label.trim().split(/\s+/)

  if (labelWords.length <= 1) {
    return [label]
  }

  const splitIndex = Math.ceil(labelWords.length / 2)

  return [
    labelWords.slice(0, splitIndex).join(' '),
    labelWords.slice(splitIndex).join(' ')
  ]
}

function getPriorityOrientationIcon(orientation) {
  if (orientation == 'row') {
    return 'view_agenda'
  }

  if (orientation == 'column') {
    return 'view_agenda'
  }

  return 'view_agenda'
}

function getPriorityOrientationTransform(orientation) {
  if (orientation == 'row') {
    return 'rotate(90deg)'
  }

  return 'rotate(0deg)'
}

function renderReadOptionsMenu(menuKey) {
  const menuConfig = readOptionsMenus[menuKey]

  if (!menuConfig || !readOptionsMenu) {
    return
  }

  const activeValue = menuConfig.getActiveValue()
  const orderedOptions = [...menuConfig.options].sort((leftOption, rightOption) => {
    if (leftOption.value === activeValue) {
      return -1
    }
    if (rightOption.value === activeValue) {
      return 1
    }
    return 0
  })

  readOptionsMenu.innerHTML = ''

  for (let option of orderedOptions) {
    const optionButton = document.createElement('button')
    optionButton.type = 'button'
    optionButton.classList.add('read-options-menu-button')

    const optionButtonContent = document.createElement('span')
    optionButtonContent.classList.add('read-options-menu-button-content')

    const optionIconElement = document.createElement('span')
    optionIconElement.classList.add('read-options-menu-icon', 'material-icons-outlined')
    optionIconElement.setAttribute('aria-hidden', 'true')
    optionIconElement.textContent = option.icon

    if (menuKey == 'orientation') {
      optionIconElement.style.display = 'inline-block'
      optionIconElement.style.transform = getPriorityOrientationTransform(option.value)
    }

    optionButtonContent.append(optionIconElement)

    const optionTextElement = document.createElement('span')
    optionTextElement.classList.add('read-options-menu-text')

    for (let labelLine of splitReadOptionsMenuLabel(option.label)) {
      const labelLineElement = document.createElement('span')
      labelLineElement.classList.add('read-options-menu-line')
      labelLineElement.textContent = labelLine
      optionTextElement.append(labelLineElement)
    }

    optionButtonContent.append(optionTextElement)
    optionButton.append(optionButtonContent)

    if (option.value === activeValue) {
      optionButton.classList.add('active-option')
    }

    optionButton.addEventListener('click', () => {
      menuConfig.onSelect(option.value)
      closeReadOptionsMenu()
    })

    readOptionsMenu.append(optionButton)
  }
}

function openReadOptionsMenu(menuKey) {
  const menuConfig = readOptionsMenus[menuKey]

  if (!menuConfig || !readOptionsButtonsContainer || !readOptionsMenu) {
    return
  }

  activeReadOptionsMenu = menuKey
  renderReadOptionsMenu(menuKey)
  setReadOptionsLabelText(menuConfig.label)
  readOptionsButtonsContainer.classList.add('menu-hidden')

  requestAnimationFrame(() => {
    readOptionsMenu.classList.add('menu-visible')
  })
}

function closeReadOptionsMenu() {
  if (!activeReadOptionsMenu || !readOptionsButtonsContainer || !readOptionsMenu) {
    return
  }

  activeReadOptionsMenu = null
  readOptionsMenu.classList.remove('menu-visible')
  readOptionsButtonsContainer.classList.remove('menu-hidden')
  setReadOptionsLabelText(defaultReadOptionsLabel)
}

function priorityListsOrientation(context) {
  if (context == 'retrieveOrientation') {
    const orientationIcon = getPriorityOrientationIcon(noteousSettings.priorityOrientation)

    readOptionsOrientationButton.innerHTML = ''
    readOptionsOrientationButton.append(document.createTextNode(orientationIcon))
    readOptionsOrientationButton.style.transform = getPriorityOrientationTransform(noteousSettings.priorityOrientation)
    selectedListContainer.classList.toggle('vertical-orientation', !isDynamicSort() && noteousSettings.priorityOrientation == 'column')
    readNotesContainer.classList.toggle('horizontal-orientation', !isDynamicSort() && noteousSettings.priorityOrientation == 'row')

    if (isDynamicSort()) {
      readNotesContainer.style.cssText = 'flex-direction: column;'
    } else if (noteousSettings.priorityOrientation == 'row') {
      readNotesContainer.style.cssText = 'flex-direction: row;'
      for (let priorityList of [readNotesListSolid, readNotesListDouble, readNotesListDotted]) {
        priorityList.style.cssText = 'flex-direction: column; min-width: 0;'
      }
    } else if (noteousSettings.priorityOrientation == 'column') {
      readNotesContainer.style.cssText = 'flex-direction: column;'
      for (let priorityList of [readNotesListSolid, readNotesListDouble, readNotesListDotted]) {
        priorityList.style.cssText = 'flex-direction: row;'
      }
    }
  } else if (context == 'change-orientation') {
    // Alterna entre 'row' e 'column'
    if (noteousSettings.priorityOrientation == 'row') {
      noteousSettings.priorityOrientation = 'column';
    } else {
      noteousSettings.priorityOrientation = 'row';
    }
    storage.saveSettings(noteousSettings);
    // Atualiza a interface após a troca
    priorityListsOrientation('retrieveOrientation');
    
    // Mostra a orientação atual no label
    const orientationText = noteousSettings.priorityOrientation == 'row' 
      ? 'Orientação: Horizontal' 
      : 'Orientação: Vertical'
    readOptionsMessage(orientationText)
  }
}

function setPriorityListsOrientation(orientation) {
  if (noteousSettings.priorityOrientation != orientation) {
    noteousSettings.priorityOrientation = orientation
    storage.saveSettings(noteousSettings)
  }

  priorityListsOrientation('retrieveOrientation')
}

readOptionsOrientationButton.addEventListener('click', () => {
  openReadOptionsMenu('orientation')
})

function readOptionsSortButtonText(context) {
  if (context == 'sort-action') {
    if (noteousSettings.sort.action == 'editedAt') {
      readOptionsSortActionButton.innerHTML = ''
      readOptionsSortActionButton.append(document.createTextNode('edit_note'))
    } else if (noteousSettings.sort.action == 'id') {
      readOptionsSortActionButton.innerHTML = ''
      readOptionsSortActionButton.append(document.createTextNode('post_add'))
    } else if (noteousSettings.sort.action == 'dynamic') {
      readOptionsSortActionButton.innerHTML = ''
      readOptionsSortActionButton.append(document.createTextNode('auto_awesome'))
    }

    // Dynamic sorting has no direction and no priority lists, so these controls don't apply
    readOptionsSort.classList.toggle('hidden-element', isDynamicSort())
    readOptionsOrientationButton.classList.toggle('hidden-element', isDynamicSort())
  } else if (context == 'sort-time') {
    if (noteousSettings.sort.time == 'recent') {
      readOptionsSort.innerHTML = ''
      readOptionsSort.append(document.createTextNode('arrow_downward'))
    } else if (noteousSettings.sort.time == 'old') {
      readOptionsSort.innerHTML = ''
      readOptionsSort.append(document.createTextNode('arrow_upward'))
    }
  }
}

function sortNotesInMemory() {
  const getSortValue = (note) => {
    const action = noteousSettings.sort.action === 'editedAt' ? 'editedAt' : 'createdAt'
    return note[action] ?? note.createdAt ?? note.id
  }

  if (isDynamicSort()) {
    sortNotesByDynamicScore(userNotes, noteousSettings.priorityOrder)
  } else if (noteousSettings.sort.time == 'recent') {
    userNotes.sort((a, b) => getSortValue(b) - getSortValue(a))
  } else if (noteousSettings.sort.time == 'old') {
    userNotes.sort((a, b) => getSortValue(a) - getSortValue(b))
  }
}

async function sortNotes(context, subcontext) {

  // previous noteous version: notes were ordened by flex-reverse. It was not real ordering.
  // noteous preview 1.7.1: updated sortNotes(). Now, it performs a real inversion, sorting the array of notes.
  // noteous preview 1.8: updated sortNotes() revisada. Now, there are two sorting criteria: (1) time (recent or old first) and (2) action (order by creation or by edition). User can choose whether to see the most recent notes first or the oldest first, and also whether the sorting should be done by creation date or by edition date.
  // noteous preview 2.0.1: refactored sortNotes() to simplify code and improve efficiency. Sorting logic is now handled by the 'set-sort' context.

  if (context == 'set-sort') {
    sortNotesInMemory()
    
    readOptionsSortButtonText('sort-time')
    readOptionsSortButtonText('sort-action')
    await renderNote('render-all', '', `${subcontext}`)

  } else if (context == 'change-sort-action') {
      if (noteousSettings.sort.action == 'editedAt') {
        noteousSettings.sort.action = 'createdAt' // Change to sort by creation date
        storage.saveSettings(noteousSettings)
        readOptionsMessage('Ordenar por: Criação')
        
      } else if (noteousSettings.sort.action == 'createdAt' || noteousSettings.sort.action == 'id') {
        noteousSettings.sort.action = 'editedAt' // Change to sort by edited date
        storage.saveSettings(noteousSettings)
        readOptionsMessage('Ordenar por: Edição')
      }
      await sortNotes('set-sort', `${window.selectedOrb}`)

  } else if (context == 'change-sort-time') {
    if (noteousSettings.sort.time == 'recent') {
      noteousSettings.sort.time = 'old' // Change to old notes first
      storage.saveSettings(noteousSettings)
      readOptionsSort.innerHTML = ''
      readOptionsSort.append(
        document.createTextNode('arrow_upward')
      )
      readOptionsMessage('Ordem: Mais antigas primeiro')
    } else if (noteousSettings.sort.time == 'old') {
      noteousSettings.sort.time = 'recent' // Change to recent notes first
      storage.saveSettings(noteousSettings)
      readOptionsSort.innerHTML = ''
      readOptionsSort.append(document.createTextNode('arrow_downward'))
      readOptionsMessage('Ordem: Mais recentes primeiro')
    }
    await sortNotes('set-sort', `${window.selectedOrb}`)
  }
}

async function setSortAction(action) {
  if (noteousSettings.sort.action != action) {
    noteousSettings.sort.action = action
    storage.saveSettings(noteousSettings)
  }

  await sortNotes('set-sort', `${window.selectedOrb}`)
}

async function setSortTime(time) {
  if (noteousSettings.sort.time != time) {
    noteousSettings.sort.time = time
    storage.saveSettings(noteousSettings)
  }

  await sortNotes('set-sort', `${window.selectedOrb}`)
}

readOptionsSort.addEventListener('click', () => {
  openReadOptionsMenu('sortTime')
})
readOptionsSortActionButton.addEventListener('click', () => {
  openReadOptionsMenu('sortAction')
})

//////////

async function renderNote(context, noteId, orb, searchTerm) {

  //ESSE CONTEXTO É USADO AO CARREGAR A PÁGINA, RENDERIZANDO TODAS AS NOTAS

  if (context == 'render-all') {
    if (highlightedNote) closeHighlightedNote(false)
    readNotesContainer.innerHTML = ''
    readNotesListSolid.innerHTML = ''
    readNotesListDouble.innerHTML = ''
    readNotesListDotted.innerHTML = ''
    readNotesListDynamic.innerHTML = ''
    await orblendEngine('update-orb-info', '', '', '', 'clean-notes-count')

    // noteous preview 1.7.1: Listas de Prioridade. Criação primeiro das notas e depois ver qual lista vai. Problema: cada nova nota reordena a Lista de Prioridade. Por exemplo, uma nova nota com prioridade dotted joga a Lista de Prioridade dotted para o primeiro lugar.

    //noteous preview 1.8: personalização de ordem de Listas de Prioridade. Revisão do código para criar as listas na ordem definida pelo usuário. Agora, renderNote() primeiro verifica a ordem das listas e depois, adiciona a nota em sua respectiva lista.

    // Na ordenação dinâmica existe apenas uma lista (grade) que recebe todas as notas
    const dynamicSort = isDynamicSort()
    readNotesContainer.classList.toggle('dynamic-sort', dynamicSort)

    for (let priority of (dynamicSort ? ['dynamic'] : noteousSettings.priorityOrder)) {
      if (!readNotesContainer.querySelector(`#read-notes-list-${priority}`)) { //Se não há lista com essa prioridade, cria seguindo a ordem salva em pelo usuário em priorityOrder
        readNotesLists[priority].classList.add('hidden-element')
        readNotesContainer.append(readNotesLists[priority])
      }

      for (let note of userNotes) {
        // Verifica se a nota atual pertence à lista de prioridade que está sendo criada. A ordem das notas dentro da lista é definida por sortNotes(). Ou seja: userNotes já vem ordenado pelo sortNotes()
        //noteous preview 1.9: ao renderizar todas as notas, se houver termo de busca, filtra as notas que contêm o termo (sem diferenciar maiúsculas e minúsculas)
        //noteous preview 2.0: ao renderizar todas as notas, verifica qual orb está selecionada
        await orblendEngine('get-storage-data')
        if ((dynamicSort || note.priority == priority) && await orblendEngine('check-selected-orb', '', note, orb) && (searchTerm == undefined || note.text.toLowerCase().includes(searchTerm.toLowerCase()))) {
          await orblendEngine('update-orb-info', '', '', '', 'increase-notes-count')
          let noteContainer = document.createElement('div')
          noteContainer.id = note.id + '-note-container'
          noteContainer.classList.add('note-container')
          setDynamicNoteSize(noteContainer, note)
          if (!noteContainer.classList.contains('row-orientation') && noteousSettings.priorityOrientation == 'row') {
            noteContainer.classList.add('row-orientation')
          } else if (!noteContainer.classList.contains('column-orientation') && noteousSettings.priorityOrientation == 'column') {
            noteContainer.classList.add('column-orientation')
          }
          if (readNotesLists[priority].classList.contains('hidden-element')) { //se Lista de Prioridade tem uma nota, então remove a classe hidden-element
            readNotesLists[priority].classList.remove('hidden-element')  
          } 
          readNotesLists[priority].append(noteContainer)
          
        //BORDER/PRIORITY
        if (dynamicSort && note.priority == 'solid') {
          noteContainer.style.borderStyle = 'solid'
        } else if (dynamicSort && note.priority == 'double') {
          noteContainer.style.borderStyle = 'double'
          noteContainer.style.borderWidth = '9px'
        } else if (dynamicSort && note.priority == 'dotted') {
          noteContainer.style.borderStyle = 'dotted'
        }

        //EDITING BUTTONS
        const editingButtonsContainer = document.createElement('div')
        editingButtonsContainer.id = note.id + '-editing-buttons-container'
        editingButtonsContainer.classList.add('editing-buttons-container', 'hidden-element')

        const acceptEditingButton = document.createElement('button')
        acceptEditingButton.id = note.id + '-accept-editing-button'
        acceptEditingButton.classList.add('action-buttons', 'accept-editing-button')
        acceptEditingButton.appendChild(document.createTextNode('Salvar edição'))

        const discardEditingButton = document.createElement('button')
        discardEditingButton.id = note.id + '-discard-editing-button'
        discardEditingButton.classList.add('action-buttons', 'material-icons')
        discardEditingButton.appendChild(document.createTextNode('close'))

        editingButtonsContainer.append(acceptEditingButton, discardEditingButton)

        //ACTION BUTTONS

        let actionButtonsContainer = document.createElement('div')
        actionButtonsContainer.id = note.id + '-action-buttons-container'
        actionButtonsContainer.classList.add('action-buttons-container')

        const actionButtonsToRender =
          window.selectedOrb === 'done'
            ? ['delete', 'restore']
            : noteousSettings.actionButtons.filter(
                (b) => b !== 'delete' && b !== 'restore'
              )

        for (let actionButton of actionButtonsToRender) {
          
            readNotesActionButtons[actionButton] = document.createElement('button')
            readNotesActionButtons[actionButton].classList.add('action-buttons', 'material-icons')
            readNotesActionButtons[actionButton].addEventListener('click', () => {
              readNotesActionHandlers[actionButton](note.id)
            })
            readNotesActionButtons[actionButton].appendChild(document.createTextNode(readNotesActionButtonsIcons[actionButton]))

            //ACESSIBILIDADE
            readNotesActionButtons[actionButton].tabIndex = tabIndexCounter += 1
            if (actionButton == 'done') {
              readNotesActionButtons[actionButton].setAttribute('aria-label', 'Concluir nota')
            } else if (actionButton == 'share') {
              readNotesActionButtons[actionButton].setAttribute('aria-label', 'Compartilhar nota')
            }
            else if (actionButton == 'copy') {
              readNotesActionButtons[actionButton].classList.add('action-button-copy')
              readNotesActionButtons[actionButton].setAttribute('aria-label', 'Copiar nota')
            }
            else if (actionButton == 'delete') {
              readNotesActionButtons[actionButton].setAttribute('aria-label', 'Apagar nota')
            }
            else if (actionButton == 'restore') {
              readNotesActionButtons[actionButton].setAttribute('aria-label', 'Restaurar nota')
            }

            actionButtonsContainer.appendChild(readNotesActionButtons[actionButton])
        }
        

        //NOTE TEXT
        let noteTextContainer = document.createElement('textarea')
        noteTextContainer.id = note.id + '-text-container'
        noteTextContainer.classList.add('note-text-container')
        noteTextContainer.setAttribute('readonly', true)
        noteTextContainer.value = `\n\n${note.text}\n`
        let noteContainerRender = document.createElement('div')
        noteContainerRender.id = note.id + '-container-render'
        noteContainerRender.classList.add('note-container-render')
        noteContainerRender.setAttribute('aria-hidden', 'true')
        noteTextContainer.addEventListener('scroll', () => {
          syncInputRenderScroll(noteTextContainer, noteContainerRender)
        })

        //DATE
        let noteDateContainer = document.createElement('div')
        noteDateContainer.id = note.id + '-note-date-container'
        noteDateContainer.classList.add('note-date-container')

        let dateElement = document.createElement('p')
        dateElement.id = note.id + '-date-element'

        //preview 2.4.2: dateElement show date dinamically

        if (noteousSettings.sort.action == 'id' || note.editedAt == undefined) {
          dateElement.appendChild(
            document.createTextNode(getDateString(note.createdAt))
          )
        } else if (note.editedAt != undefined && noteousSettings.sort.action != 'id') {
          //if note was already edited
          dateElement.appendChild(
            document.createTextNode(getDateString(note.editedAt))
          )
        }

        //ACESSIBILIDADE

        noteTextContainer.tabIndex = tabIndexCounter += 1
        noteTextContainer.setAttribute('aria-label', 'Anotação:' + note.text)
        noteTextContainer.addEventListener('keyup', (event) => {
          if (event.key === 'Enter' && noteTextContainer.hasAttribute('readonly')) {
            openOrEditNote(note.id)
          }
        })

        

        //APPENDS
        noteDateContainer.appendChild(dateElement)
        noteContainer.appendChild(editingButtonsContainer)
        noteContainer.appendChild(actionButtonsContainer)
        noteContainer.appendChild(noteContainerRender)
        noteContainer.appendChild(noteTextContainer)
        noteContainer.appendChild(noteDateContainer)
        orblendEngine('enable-smart-calc', '', noteTextContainer)
        await syncInputRenderText(noteTextContainer, noteContainerRender)
        syncInputRenderScroll(noteTextContainer, noteContainerRender)
        noteContainer.addEventListener('click', event => {
          if (!event.target.closest('.action-buttons-container, .editing-buttons-container')) openOrEditNote(note.id)
        })
        }
      }
  }

    syncWriteInputRender()

    if (!dynamicSort) {
      readNotesContainer.append(priorityPillsContainer)
      readNotesContainer.append(selectedListContainer)
      showSelectedPriorityList()
    }
    priorityListsOrientation('retrieveOrientation')
    playPriorityListsOrbAnimation()

    setTimeout(() => {
      //css inicia em 0. Após renderizar, altera para 1
      readPanel.style.cssText = 'opacity: 1; transform: translateY(-10px);'
    }, 300)
  }
  
  // ESSE CONTEXTO É USADO AO ADICIONAR NOTA, PARA RENDERIZÁ-LA
  
  else if (context == 'add') {
    await renderNote('render-all', '', window.selectedOrb, readOptionsSearchInput.value || undefined)
    return
    // A new note is always the freshest one, so it goes first in both modes
    for (let priority of (isDynamicSort() ? ['dynamic'] : noteousSettings.priorityOrder)) {
      for (let note of userNotes) {
        if (note.id == noteId) {
          if (isDynamicSort() || note.priority == priority) {
          let noteContainer = document.createElement('div')
          noteContainer.id = note.id + '-note-container'
          noteContainer.classList.add('note-container')
          setDynamicNoteSize(noteContainer, note)
          if (!noteContainer.classList.contains('row-orientation') && noteousSettings.priorityOrientation == 'row') {
            noteContainer.classList.add('row-orientation')
          } else if (!noteContainer.classList.contains('column-orientation') && noteousSettings.priorityOrientation == 'column') {
            noteContainer.classList.add('column-orientation')
          }
          if (readNotesLists[priority].classList.contains('hidden-element')) { //se Lista de Prioridade tem uma nota, então remove a classe hidden-element
            readNotesLists[priority].classList.remove('hidden-element')  
          } 
          readNotesLists[priority].prepend(noteContainer)

          //BORDER/PRIORITY
          if (note.priority == 'solid') {
            noteContainer.style.cssText = 'border-style: solid;'
          } else if (note.priority == 'double') {
            noteContainer.style.cssText = 'border-style: double; border-width: 9px;'
          } else if (note.priority == 'dotted') {
            noteContainer.style.cssText = 'border-style: dotted;'
          }

          //EDITING BUTTONS
          const editingButtonsContainer = document.createElement('div')
          editingButtonsContainer.id = note.id + '-editing-buttons-container'
          editingButtonsContainer.classList.add('editing-buttons-container', 'hidden-element')

          const acceptEditingButton = document.createElement('button')
          acceptEditingButton.id = note.id + '-accept-editing-button'
          acceptEditingButton.classList.add('action-buttons')
          acceptEditingButton.appendChild(document.createTextNode('Salvar edição'))

          const discardEditingButton = document.createElement('button')
          discardEditingButton.id = note.id + '-discard-editing-button'
          discardEditingButton.classList.add('action-buttons', 'material-icons')
          discardEditingButton.appendChild(document.createTextNode('close'))

          editingButtonsContainer.append(acceptEditingButton, discardEditingButton)

          //ACTION BUTTONS

          let actionButtonsContainer = document.createElement('div')
          actionButtonsContainer.id = note.id + '-action-buttons-container'
          actionButtonsContainer.classList.add('action-buttons-container')

          const actionButtonsToRender =
            window.selectedOrb === 'done'
              ? ['delete', 'restore']
              : noteousSettings.actionButtons.filter(
                  (b) => b !== 'delete' && b !== 'restore'
                )

          for (let actionButton of actionButtonsToRender) {
            readNotesActionButtons[actionButton] = document.createElement('button')
            readNotesActionButtons[actionButton].classList.add('action-buttons', 'material-icons')
            readNotesActionButtons[actionButton].addEventListener('click', () => {
              readNotesActionHandlers[actionButton](note.id)
            })
            readNotesActionButtons[actionButton].appendChild(document.createTextNode(readNotesActionButtonsIcons[actionButton]))

            //ACESSIBILIDADE
            readNotesActionButtons[actionButton].tabIndex = tabIndexCounter += 1
            if (actionButton == 'done') {
              readNotesActionButtons[actionButton].setAttribute('aria-label', 'Concluir nota')
            } else if (actionButton == 'share') {
              readNotesActionButtons[actionButton].setAttribute('aria-label', 'Compartilhar nota')
            }
            else if (actionButton == 'copy') {
              readNotesActionButtons[actionButton].classList.add('action-button-copy')
              readNotesActionButtons[actionButton].setAttribute('aria-label', 'Copiar nota')
            }
            else if (actionButton == 'delete') {
              readNotesActionButtons[actionButton].setAttribute('aria-label', 'Apagar nota')
            }
            else if (actionButton == 'restore') {
              readNotesActionButtons[actionButton].setAttribute('aria-label', 'Restaurar nota')
            }

            actionButtonsContainer.appendChild(readNotesActionButtons[actionButton])
          }
        

          //NOTE TEXT
          let noteTextContainer = document.createElement('textarea')
          noteTextContainer.id = note.id + '-text-container'
          noteTextContainer.classList.add('note-text-container')
          noteTextContainer.setAttribute('readonly', true)
          noteTextContainer.addEventListener('click', () => {
            if (noteTextContainer.hasAttribute('readonly')) {
              openOrEditNote(note.id)
            }
          })
          noteTextContainer.value = `\n\n${note.text}\n`

          //DATE
          let noteDateContainer = document.createElement('div')
          noteDateContainer.id = note.id + '-note-date-container'
          noteDateContainer.classList.add('note-date-container')

          let dateElement = document.createElement('p')
          dateElement.id = note.id + '-date-element'

          if (note.editedAt == undefined) {
            dateElement.appendChild(
              document.createTextNode(getDateString(note.createdAt))
            )
          } else if (note.editedAt != undefined) {
            dateElement.appendChild(
              document.createTextNode(getDateString(note.editedAt))
            )
          }

          //ACESSIBILIDADE

          noteTextContainer.tabIndex = tabIndexCounter += 1
          noteTextContainer.setAttribute('aria-label', 'Anotação:' + note.text)
          noteTextContainer.addEventListener('keyup', (event) => {
            if (event.key === 'Enter' && noteTextContainer.hasAttribute('readonly')) {
              openOrEditNote(note.id)
            }
          })

          //APPENDS

          noteDateContainer.appendChild(dateElement)
          noteContainer.appendChild(editingButtonsContainer)
          noteContainer.appendChild(actionButtonsContainer)
          noteContainer.appendChild(noteTextContainer)
          noteContainer.appendChild(noteDateContainer)
          }  
        }
      }    
    }
  }
}

//////////

async function addNote() {
  if (writeInput.value || '') {
    const noteData = {
      text: writeInput.value,
      priority: noteousSettings.priority,
      link: await orblendEngine('has-link', '', writeInput.value)
    }

    const objNote = await storage.addNote(noteData)
    userNotes.unshift(objNote)
    updateReadOptionsUI()
    orblendEngine('change')

    // If this note contains a link, ensure the 'link' orb is available
    if (objNote.link && !noteousSettings.orbsIndex.includes('link')) {
      noteousSettings.orbsIndex.push('link')
      storage.saveSettings(noteousSettings)
      orblendEngine('app-load', '', userNotes)
    }

    await renderNote('add', objNote.id)
    writeInput.value = ''
    if (screen.width > 450) {
      writeInput.focus()
    }
    orblendEngine('on-change-input')
    syncWriteInputRender()
    orblendEngine('update-orb-info', '', '', '', 'increase-notes-count')
  }
}

writeButtonAdd.addEventListener('click', addNote)

writeInput.addEventListener('input', () => {
  orblendEngine('on-change-input')
  syncWriteInputRender()
})

// noteous preview 1.9: nova experiência ao sair sem salvar uma nota
writeButtonDismiss.addEventListener('click', async () => {
  writeInput.value = ''
  noteousSettings.input = ''
  orblendEngine('on-change-input')
  syncWriteInputRender()
  storage.saveSettings(noteousSettings)
  writeButtonDismiss.classList.add('hidden-element')
  writeInput.focus()
})

//////////

//CONCLUIR NOTA
let timeoutID
async function doneNote(noteId) {
  let noteContainer = document.getElementById(noteId + '-note-container')

  if (noteContainer?.dataset.doneAnimating === 'true') {
    return
  }

  if (!document.getElementById(`done-orb-button`)) {
    orblendEngine('create-orb', '', '', 'done')
  }

  await animateNoteIntoDoneOrb(noteContainer)

  if (noteContainer != null) {
    noteContainer.remove()
  }
  if (!isDynamicSort()) showSelectedPriorityList()

  for (let note of userNotes) {
    if (note.id === noteId) {
      note.done = true
      await storage.updateNote(note)
    }
  }

  orblendEngine('change')
  orblendEngine('update-orb-info', '', '', '', 'decrease-notes-count')
}

async function deleteNote(noteId) {
  setTimeout(() => {
    let noteContainer = document.getElementById(noteId + '-note-container')
    noteContainer.style.cssText = 'opacity: 0;  transform: scale(70%);'
    setTimeout(async () => {
      noteContainer.remove()
      userNotes = userNotes.filter(note => note.id !== noteId)
      await storage.deleteNote(noteId)
      if (!userNotes.some(note => note.done === true)) {
        document.getElementById('done-orb-button')?.remove()
        if (window.selectedOrb === 'done') {
          document.getElementById('donutdough-orb-button')?.click()
        }
      }
      updateReadOptionsUI()
      if (!isDynamicSort()) showSelectedPriorityList()
      orblendEngine('change')
      orblendEngine('update-orb-info')
    }, 100)
  }, 100)
}

async function restoreNote(noteId) {
  for (let note of userNotes) {
    if (note.id === noteId) {
      note.done = false
      await storage.updateNote(note)
      break
    }
  }
  location.reload()
}

//////////
//SHARE NOTE
function shareNote(noteId) {
  for (let note of userNotes) {
    if (note.id === noteId) {
      if (navigator.share) {
        navigator
          .share({
            title: 'Anotação do Noteous',
            text: note.text
          })
          .then(() => {
            const actionMessage = document.createElement('p')
            actionMessage.classList.add('action-message')
            actionMessage.appendChild(document.createTextNode('Compartilhando nota...'))
            const actionButtonsContainer = document.getElementById(noteId + '-action-buttons-container')
            actionButtonsContainer.querySelectorAll('.action-buttons').forEach(button => button.classList.add('invisible-element'))
            setTimeout(() => {
              actionButtonsContainer.classList.add('expanded')
              actionButtonsContainer.appendChild(actionMessage)
            }, 200)
                setTimeout(() => {
                actionMessage.style.opacity = '0'
                setTimeout(() => {
                  actionButtonsContainer.removeChild(actionMessage)
                  actionButtonsContainer.classList.remove('expanded')
                  actionButtonsContainer.querySelectorAll('.action-buttons').forEach(button => button.classList.remove('invisible-element'))
                }, 200)
              }, 1500)
            })
          .catch((error) => console.log('Error sharing', error))
      } else {
        // fallback
        alert('Seu navegador não suporta o recurso de compartilhamento.')
      }
    }
  }
}

//COPY NOTE
function copyNote(noteId) {
  for (let note of userNotes) {
    if (note.id === noteId) {
      navigator.clipboard.writeText(note.text)
        .then(() => {
          const actionMessage = document.createElement('p')
          actionMessage.classList.add('action-message')
          actionMessage.appendChild(document.createTextNode('Texto da nota copiado'))
          const actionButtonsContainer = document.getElementById(noteId + '-action-buttons-container')
          actionButtonsContainer.querySelectorAll('.action-buttons').forEach(button => button.classList.add('invisible-element'))
          setTimeout(() => {
            actionButtonsContainer.classList.add('expanded')
            actionButtonsContainer.appendChild(actionMessage)
          }, 200)
          actionButtonsContainer.setAttribute('aria-label', 'Texto da nota copiado')
          actionButtonsContainer.ariaLive = 'assertive'
              setTimeout(() => {
              actionMessage.style.opacity = '0'
              setTimeout(() => {
                actionButtonsContainer.removeChild(actionMessage)
                actionButtonsContainer.classList.remove('expanded')
                actionButtonsContainer.querySelectorAll('.action-buttons').forEach(button => button.classList.remove('invisible-element'))
                actionButtonsContainer.ariaLive = undefined
              }, 200)
            }, 1500)
        })
        .catch((error) => console.log('Erro ao copiar nota', error))
    }
  }
}

//////////

function setEditMode(context) {
  if (context == 'edit-mode-on') {
    window.editMode = true
    priorityButton.classList.add('edit-mode')
    writeLabel.classList.add('write-label-hidden')
    writeInputWrapper.classList.add('orb-done')
    writeInputWrapper.classList.add('rounded-bottom')
    writeButtonsContainer.classList.add('hidden-buttons')
    orbsListContainer.classList.add('invisible-element')
    writeInput.placeholder = ''
    writeInput.disabled = true
    syncWriteInputRender()
  } else if (context == 'edit-mode-off') {
    window.editMode = false
    priorityButton.classList.remove('edit-mode')
    writeLabel.classList.remove('write-label-hidden')
    writeInputWrapper.classList.remove('orb-done')
    writeInput.value != '' ? writeInputWrapper.classList.remove('rounded-bottom') : null
    writeInput.value != '' ? writeButtonsContainer.classList.remove('hidden-buttons') : null
    orbsListContainer.classList.remove('invisible-element')
    writeInput.placeholder = '✏️ Anote aqui'
    writeInput.disabled = false
    syncWriteInputRender()
  }
}

async function updateSavedNoteInList(note, element) {
  sortNotesInMemory()
  const text = element.querySelector('.note-text-container')
  const render = element.querySelector('.note-container-render')
  const date = element.querySelector('.note-date-container p')
  text.setAttribute('aria-label', 'Anotação:' + note.text)
  await syncInputRenderText(text, render)
  syncInputRenderScroll(text, render)
  date.textContent = getDateString(
    noteousSettings.sort.action == 'id' ? note.createdAt : note.editedAt
  )

  const matchesOrb = await orblendEngine('check-selected-orb', '', note, window.selectedOrb)
  const matchesSearch = note.text.toLowerCase().includes(readOptionsSearchInput.value.toLowerCase())
  if (!matchesOrb || !matchesSearch) {
    element.remove()
    await orblendEngine('update-orb-info', '', '', '', 'decrease-notes-count')
  } else {
    const target = readNotesLists[isDynamicSort() ? 'dynamic' : note.priority]
    if (isDynamicSort()) {
      setDynamicNoteSize(element, note)
      element.style.borderStyle = note.priority
      element.style.borderWidth = note.priority === 'double' ? '9px' : '6px'
    }
    const followingIds = new Set(userNotes.slice(userNotes.indexOf(note) + 1).map(item => `${item.id}-note-container`))
    const next = Array.from(target.children).find(child => followingIds.has(child.id)) || null
    if (element.parentElement !== target || element.nextElementSibling !== next) {
      target.insertBefore(element, next)
    }
    target.classList.remove('hidden-element')
  }
  if (!isDynamicSort()) showSelectedPriorityList()
}

// Opened notes never shrink below the size of a vertical priority list note
const highlightedNoteMinWidth = 275
const highlightedNoteMinHeight = 300

function openOrEditNote(noteId) {
  if (highlightedNote) {
    if (highlightedNote.note.id !== noteId || highlightedNote.editing) return
    highlightedNote.editing = true
    highlightedNote.initialText = highlightedNote.text.value
    highlightedNote.text.removeAttribute('readonly')
    highlightedNote.date.classList.add('hidden-element')
    setEditMode('edit-mode-on')
    highlightedNote.text.focus()
    return
  }

  const note = userNotes.find(item => item.id === noteId)
  const element = document.getElementById(`${noteId}-note-container`)
  if (!note || !element) return
  const text = document.getElementById(`${noteId}-text-container`)
  const render = document.getElementById(`${noteId}-container-render`)
  text.classList.remove('note-text-return')
  render.classList.remove('note-text-return')
  const buttons = document.getElementById(`${noteId}-editing-buttons-container`)
  const accept = document.getElementById(`${noteId}-accept-editing-button`)
  const discard = document.getElementById(`${noteId}-discard-editing-button`)
  const actions = document.getElementById(`${noteId}-action-buttons-container`)
  actions.classList.remove('note-actions-return')
  const date = document.getElementById(`${noteId}-note-date-container`)
  const rect = element.getBoundingClientRect()
  const placeholder = document.createElement('div')
  placeholder.className = 'note-placeholder'
  placeholder.style.width = `${rect.width}px`
  placeholder.style.height = `${rect.height}px`
  element.before(placeholder)
  const originalStyle = element.getAttribute('style')
  const overlay = document.createElement('div')
  overlay.className = 'highlighted-note-overlay'
  document.body.append(overlay)
  document.body.append(element)
  const backgroundElements = Array.from(document.body.children)
    .filter(child => child !== element && child !== overlay)
    .map(child => ({ element: child, inert: child.inert }))
  for (const background of backgroundElements) background.element.inert = true
  element.classList.add('highlighted')
  element.setAttribute('role', 'dialog')
  element.setAttribute('aria-modal', 'true')
  element.setAttribute('aria-label', 'Nota em destaque')
  element.style.borderStyle = note.priority
  element.style.borderWidth = note.priority === 'double' ? '9px' : '6px'
  Object.assign(element.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` })
  buttons.classList.remove('hidden-element')
  actions.classList.add('hidden-element')
  accept.textContent = 'Fechar nota'
  discard.classList.add('hidden-element')
  highlightedNote = { note, element, text, render, buttons, accept, discard, actions, date, placeholder, originalStyle, overlay, backgroundElements, editing: false, hasEdited: false }
  text.oninput = () => {
    syncInputRenderText(text, render)
    syncInputRenderScroll(text, render)
    if (highlightedNote?.element === element && highlightedNote.editing && !highlightedNote.hasEdited && text.value !== highlightedNote.initialText) {
      highlightedNote.hasEdited = true
      accept.textContent = 'Salvar nota'
      discard.classList.remove('hidden-element')
    }
  }
  enableOverlayDismiss(overlay, () => {
    if (highlightedNote?.element === element && !highlightedNote.editing) closeHighlightedNote()
  })
  accept.focus({ preventScroll: true })
  note.lastActivityAt = Date.now()
  storage.updateNote(note).catch(error => console.error('Falha ao registrar abertura da nota', error))

  const height = Math.min(Math.max(rect.height, text.scrollHeight, highlightedNoteMinHeight), window.innerHeight - 32)
  const width = Math.min(Math.max(rect.width * 1.1, highlightedNoteMinWidth), window.innerWidth - 16)
  const left = (window.innerWidth - width) / 2
  const top = Math.max(8, (window.innerHeight - height) / 2)
  void element.offsetWidth
  requestAnimationFrame(() => {
    if (highlightedNote?.element === element) {
      element.classList.add('highlighted-visible')
      overlay.classList.add('highlighted-note-overlay-visible')
      Object.assign(element.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` })
      syncInputRenderScroll(text, render)
    }
  })
  accept.onclick = async () => {
    if (!highlightedNote || highlightedNote.element !== element) return
    if (highlightedNote.editing && highlightedNote.hasEdited) {
      let value = text.value
      if (value.startsWith('\n\n')) value = value.slice(2)
      if (value.endsWith('\n')) value = value.slice(0, -1)
      if (value) {
        note.text = value
        note.editedAt = Date.now()
        note.lastActivityAt = note.editedAt
        note.link = await orblendEngine('has-link', '', note.text)
        await storage.updateNote(note)
        if (note.link && !noteousSettings.orbsIndex.includes('link')) {
          noteousSettings.orbsIndex.push('link')
          storage.saveSettings(noteousSettings)
          orblendEngine('app-load', '', userNotes)
        }
        await closeHighlightedNote()
        await updateSavedNoteInList(note, element)
        return
      }
      await closeHighlightedNote()
    } else {
      await closeHighlightedNote()
    }
  }
  discard.onclick = () => closeHighlightedNote()
}

async function closeHighlightedNote(animate = true) {
  const state = highlightedNote
  if (!state) return
  highlightedNote = null
  if (state.editing) setEditMode('edit-mode-off')
  state.text.setAttribute('readonly', true)
  state.buttons.classList.add('hidden-element')
  state.date.classList.remove('hidden-element')
  state.element.classList.remove('highlighted-visible')
  state.overlay.classList.remove('highlighted-note-overlay-visible')
  if (animate && state.placeholder.isConnected) {
    state.element.classList.add('note-returning')
    const rect = state.placeholder.getBoundingClientRect()
    Object.assign(state.element.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` })
    await new Promise(resolve => setTimeout(resolve, 300))
  }
  state.text.value = `\n\n${state.note.text}\n`
  await syncInputRenderText(state.text, state.render)
  syncInputRenderScroll(state.text, state.render)
  if (state.placeholder.isConnected) state.placeholder.replaceWith(state.element)
  else state.element.remove()
  state.element.classList.remove('highlighted', 'highlighted-visible', 'note-returning')
  state.element.removeAttribute('role')
  state.element.removeAttribute('aria-modal')
  state.element.removeAttribute('aria-label')
  state.overlay.remove()
  for (const background of state.backgroundElements) background.element.inert = background.inert
  if (state.originalStyle === null) state.element.removeAttribute('style')
  else state.element.setAttribute('style', state.originalStyle)
  if (animate && state.element.isConnected) {
    state.actions.classList.add('note-actions-return')
    state.text.classList.add('note-text-return')
    state.render.classList.add('note-text-return')
  }
  state.actions.classList.remove('hidden-element')
  if (!isDynamicSort() && selectedListContainer.isConnected) showSelectedPriorityList()
  if (animate && state.element.isConnected) state.text.focus({ preventScroll: true })
}

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && highlightedNote && !highlightedNote.editing) {
    closeHighlightedNote()
  }
})
