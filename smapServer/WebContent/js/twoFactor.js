/*
 This file is part of SMAP.

 SMAP is free software: you can redistribute it and/or modify
 it under the terms of the GNU General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 SMAP is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU General Public License for more details.

 You should have received a copy of the GNU General Public License
 along with SMAP.  If not, see <http://www.gnu.org/licenses/>.

 */

"use strict";

/*
 * The two factor challenge.
 *
 * Apache has already accepted the password by the time this page loads - REMOTE_USER is
 * set, which is how the service below knows whose code to check.  Until a code is
 * accepted the console services refuse every request.
 *
 * Deliberately standalone rather than part of a bundle: it has to work when nothing else
 * on the site will answer.
 */

var DEFAULT_TARGET = '/app/';

/*
 * Only follow "next" if it is a path on this site.  A value starting "//" or containing a
 * scheme would be an open redirect, sending the user somewhere else immediately after they
 * have authenticated.
 * Resolve it the way the browser will, rather than checking characters, as the browser strips
 * tabs and newlines so "/\t/evil.com" becomes "//evil.com"
 */
function safeTarget(next) {
    if (!next || next.charAt(0) !== '/') {
        return DEFAULT_TARGET;
    }
    var url;
    try {
        url = new URL(next, window.location.origin);
    } catch (e) {
        return DEFAULT_TARGET;
    }
    if (url.origin !== window.location.origin) {
        return DEFAULT_TARGET;
    }
    if (url.pathname.indexOf('/app/twoFactor.html') === 0) {
        return DEFAULT_TARGET;      // Do not send the user back here
    }
    return url.pathname + url.search + url.hash;
}

function getNext() {
    var params = new URLSearchParams(window.location.search);
    return safeTarget(params.get('next'));
}

/*
 * Error text from a failed call, or send the user back to log on if the session has expired
 */
function failed(xhr, err, $alert) {
    if (xhr.status === 401 || (xhr.responseText || '').indexOf('notloggedin') >= 0) {
        window.location.href = '/inlineLogin.html';     // Session has expired
        return;
    }
    $alert.removeClass('d-none').text(xhr.responseText || err || 'That code is not correct');
}

/*
 * The code was accepted, either at the challenge or to finish enrolment
 */
function submitCode(url, $input, $button, $alert) {
    var code = $input.val();
    if (!code) {
        return;
    }
    $alert.addClass('d-none').text('');
    $button.prop('disabled', true);
    $.ajax({
        type: 'POST',
        url: url,
        cache: false,
        contentType: 'application/x-www-form-urlencoded',
        data: {code: code},
        success: function () {
            window.location.href = getNext();
        },
        error: function (xhr, textStatus, err) {
            $button.prop('disabled', false);
            $input.val('').focus();
            failed(xhr, err, $alert);
        }
    });
}

/*
 * Two factor is required of this user and not set up.  Start enrolment and show the key to add
 * to the authenticator app.
 */
function showEnrol(status) {
    $('#tfEnrol').removeClass('d-none');
    if (status.due && !status.mustEnrol) {
        var due = new Date(status.due);
        $('#tfEnrolDue').removeClass('d-none')
            .text('Two factor authentication is required from ' + due.toLocaleDateString() + '.');
        $('#tfLater').removeClass('d-none').attr('href', getNext());
    }
    $.ajax({
        type: 'POST',
        url: '/surveyKPI/twofactor/enrol',
        cache: false,
        dataType: 'json',
        success: function (data) {
            if (data.qrPng && data.qrPng.indexOf('data:image/png;base64,') === 0) {
                $('#tfQr').attr('src', data.qrPng).removeClass('d-none');
            }
            $('#tfSecret').text(data.secret || '');
            $('#enrolCode').focus();
        },
        error: function (xhr, textStatus, err) {
            failed(xhr, err, $('#tfEnrolAlert'));
        }
    });
}

$(document).ready(function () {

    if (typeof setTheme === 'function') {
        setTheme(true);
    }

    $('#tfChallengeForm').on('submit', function (e) {
        e.preventDefault();
        submitCode('/surveyKPI/twofactor/verify', $('#code'), $('#tfSubmit'), $('#tfAlert'));
    });

    $('#tfEnrolForm').on('submit', function (e) {
        e.preventDefault();
        submitCode('/surveyKPI/twofactor/confirm', $('#enrolCode'), $('#tfEnrolSubmit'), $('#tfEnrolAlert'));
    });

    /*
     * A user who has two factor set up gets the challenge.  One who is required to set it up, and
     * has not, gets enrolment.  Anyone else has nothing to do here.
     */
    $.ajax({
        url: '/surveyKPI/twofactor/status',
        cache: false,
        dataType: 'json',
        success: function (status) {
            if (status.enabled) {
                $('#tfChallenge').removeClass('d-none');
                $('#code').focus();
            } else if (status.required) {
                showEnrol(status);
            } else {
                window.location.href = getNext();
            }
        },
        error: function (xhr, textStatus, err) {
            $('#tfChallenge').removeClass('d-none');
            failed(xhr, err, $('#tfAlert'));
        }
    });
});
